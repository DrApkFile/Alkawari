import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { REPO_ROOT } from "../lib/paths.ts";
import { entryDescription } from "./markdown.ts";

const SEARCH_URL = "https://api.github.com/search/repositories";
const QUERIES = ['"Reactive Omni Buildathon"', '"Reactive Omni Buildathon" in:readme'] as const;
const PER_PAGE = 100;
const MAX_PAGES = 10;
const SEARCH_PAUSE_MS = 3_000;
const FETCH_TIMEOUT_MS = 20_000;
const FETCH_ATTEMPTS = 4;
const README_NAMES = ["README.md", "readme.md", "Readme.md", "README.MD", "README", "README.markdown", "README.rst"] as const;
const SOURCE_DIR = `${REPO_ROOT}evidence/benchmark/sources`;
const OUT_FILE = `${REPO_ROOT}eval/sources/b2-entries.json`;
const EXCLUSIONS_FILE = `${REPO_ROOT}eval/sources/b2-exclusions.json`;
const HEADERS = { Accept: "application/vnd.github+json", "User-Agent": "alkawari-eval" };

const repo = z.object({
  full_name: z.string(),
  html_url: z.string(),
  description: z.string().nullable(),
  fork: z.boolean(),
  default_branch: z.string(),
  pushed_at: z.string(),
});
type Repo = z.infer<typeof repo>;
const searchPage = z.object({ total_count: z.number(), incomplete_results: z.boolean(), items: z.array(repo) });
const exclusions = z.strictObject({ note: z.string(), excluded: z.array(z.strictObject({ repo: z.string(), reason: z.string() })) });

function sha256(data: Uint8Array | string): string {
  return createHash("sha256").update(data).digest("hex");
}

async function search(query: string): Promise<{ query: string; totalCount: number; incomplete: boolean; repos: Repo[] }> {
  const repos: Repo[] = [];
  let totalCount = 0;
  let incomplete = false;
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const url = `${SEARCH_URL}?${new URLSearchParams({ q: query, per_page: String(PER_PAGE), page: String(page) }).toString()}`;
    const response = await fetch(url, { headers: HEADERS });
    if (!response.ok) throw new Error(`GitHub search ${query} page ${page}: HTTP ${response.status}`);
    const parsed = searchPage.parse(await response.json());
    totalCount = parsed.total_count;
    incomplete ||= parsed.incomplete_results;
    repos.push(...parsed.items);
    await delay(SEARCH_PAUSE_MS);
    if (parsed.items.length < PER_PAGE) break;
  }
  return { query, totalCount, incomplete, repos };
}

async function fetchWithRetry(url: string): Promise<Response> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    } catch (error: unknown) {
      if (attempt >= FETCH_ATTEMPTS) throw error;
      await delay(SEARCH_PAUSE_MS);
    }
  }
}

async function readme(entry: Repo): Promise<{ name: string; bytes: Uint8Array } | null> {
  for (const name of README_NAMES) {
    const response = await fetchWithRetry(`https://raw.githubusercontent.com/${entry.full_name}/${entry.default_branch}/${name}`);
    if (response.ok) return { name, bytes: new Uint8Array(await response.arrayBuffer()) };
  }
  return null;
}

const readAt = new Date().toISOString();
const excluded = exclusions.parse(JSON.parse(readFileSync(EXCLUSIONS_FILE, "utf8")));
const excludedReason = new Map(excluded.excluded.map((entry) => [entry.repo, entry.reason]));
const results = [];
for (const query of QUERIES) results.push(await search(query));
const byName = new Map<string, Repo>();
for (const result of results) for (const entry of result.repos) if (!byName.has(entry.full_name)) byName.set(entry.full_name, entry);
const sorted = [...byName.values()].sort((a, b) => a.full_name.toLowerCase().localeCompare(b.full_name.toLowerCase()));

const entries = [];
const dropped = [];
for (const entry of sorted) {
  const reason = excludedReason.get(entry.full_name);
  const file = await readme(entry);
  const text = file === null ? null : new TextDecoder().decode(file.bytes);
  const base = { repo: entry.full_name, url: entry.html_url, fork: entry.fork, repoPushedAt: entry.pushed_at, readmeFile: file?.name ?? null, readmeSha256: file === null ? null : sha256(file.bytes) };
  const description = entryDescription(entry.description, text);
  if (reason !== undefined) dropped.push({ ...base, reason });
  else if (entry.fork) dropped.push({ ...base, reason: "FORK: a fork of another repository" });
  else if (description === null) dropped.push({ ...base, reason: "NO_DESCRIPTION: no About line, and the README rule found no description paragraph or 4-word title" });
  else entries.push({ ...base, aboutLine: entry.description, description: description.text, descriptionSource: description.source });
}
const missing = [...excludedReason.keys()].filter((name) => !byName.has(name));
if (missing.length > 0) throw new Error(`exclusions name repos the search did not return: ${missing.join(", ")}`);

mkdirSync(SOURCE_DIR, { recursive: true });
const searchFile = `${SOURCE_DIR}/b2-github-search-${readAt.replace(/[:.]/g, "-")}.json`;
writeFileSync(searchFile, `${JSON.stringify({ readAt, endpoint: SEARCH_URL, results }, null, 2)}\n`, { flag: "wx" });
writeFileSync(OUT_FILE, `${JSON.stringify({
  readAt,
  queries: QUERIES,
  searchRecord: searchFile.slice(REPO_ROOT.length),
  rule: "Description = the repo's GitHub About line, verbatim. If it is empty: the first rendered line of the README's intro (before the first ## heading) that is not a heading, badge, image, HTML, table, list item, link, a line ending in ':', a line of fewer than 4 words, or a line starting with event metadata (track, event, status, built for the buildathon, live, demo, deployed, submission); hard-wrapped source lines are joined with one space and blockquote markers are removed. Else the H1 title if it has at least 4 words. Else the repo is dropped as NO_DESCRIPTION. Inline Markdown is kept as written.",
  entries,
  dropped,
}, null, 2)}\n`);
process.stdout.write(`${entries.length} entries, ${dropped.length} dropped; ${searchFile.slice(REPO_ROOT.length)}\n`);
