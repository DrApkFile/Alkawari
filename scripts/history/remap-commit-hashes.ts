import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const OUT_DIR = join(ROOT, "evidence", "history-rewrite");
const OUT_FILE = join(OUT_DIR, "commit-hash-remap.json");
const MIN_ABBREV = 7;
const FULL_HASH = 40;
const HEX_TOKEN = /(?<![0-9a-fA-Fx])[0-9a-f]{7,40}(?![0-9a-fA-F])/g;

type Replacement = { file: string; line: number; from: string; to: string; allDigits: boolean };

const mapPath = process.argv[2];
if (mapPath === undefined) {
  process.stderr.write("usage: tsx scripts/history/remap-commit-hashes.ts <filter-repo commit-map>\n");
  process.exit(1);
}

const pairs = readFileSync(mapPath, "utf8")
  .split("\n")
  .slice(1)
  .filter((row) => row.trim() !== "")
  .map((row) => {
    const [oldHash, newHash] = row.trim().split(/\s+/);
    if (oldHash === undefined || newHash === undefined || oldHash.length !== FULL_HASH || newHash.length !== FULL_HASH) {
      throw new Error(`malformed commit-map row: ${row}`);
    }
    return { oldHash, newHash };
  });

const allOld = pairs.map((pair) => pair.oldHash);
const changed = new Map(pairs.filter((pair) => pair.oldHash !== pair.newHash).map((pair) => [pair.oldHash, pair.newHash]));

function rewrittenTarget(token: string): string | undefined {
  if (token.length < MIN_ABBREV) return undefined;
  const matches = allOld.filter((hash) => hash.startsWith(token));
  if (matches.length !== 1) return undefined;
  const full = matches[0];
  if (full === undefined) return undefined;
  const target = changed.get(full);
  return target === undefined ? undefined : target.slice(0, token.length);
}

const textFiles = execFileSync("git", ["grep", "-I", "-l", "-E", "[0-9a-f]{7}", "--", "."], { cwd: ROOT, encoding: "utf8" })
  .split("\n")
  .filter((file) => file !== "" && !file.startsWith("evidence/history-rewrite/"));

const replacements: Replacement[] = [];
for (const file of textFiles) {
  const path = join(ROOT, file);
  const before = readFileSync(path, "utf8");
  const lines = before.split("\n");
  const after = lines
    .map((text, index) =>
      text.replace(HEX_TOKEN, (token) => {
        const target = rewrittenTarget(token);
        if (target === undefined) return token;
        replacements.push({ file, line: index + 1, from: token, to: target, allDigits: /^\d+$/.test(token) });
        return target;
      }),
    )
    .join("\n");
  if (after !== before) writeFileSync(path, after);
}

mkdirSync(OUT_DIR, { recursive: true });
const record = {
  kind: "commit-hash-remap",
  reason: "History rewritten with git-filter-repo to drop a Co-Authored-By trailer; trees, authors and dates unchanged",
  commitsRewritten: changed.size,
  commitsUnchanged: pairs.length - changed.size,
  map: Object.fromEntries(changed),
  filesChanged: [...new Set(replacements.map((entry) => entry.file))].sort(),
  replacements,
};
writeFileSync(OUT_FILE, `${JSON.stringify(record, null, 2)}\n`);
process.stdout.write(`${replacements.length} replacements in ${record.filesChanged.length} files; ${replacements.filter((entry) => entry.allDigits).length} all-digit tokens to review\n`);
