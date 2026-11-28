import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { APP_ENV_FILE, REPO_ROOT } from "../lib/paths.ts";
import { generationRecord, numberedSentences } from "../lib/sources.ts";

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
const MODEL = "nvidia/nemotron-3.5-super-vl:free";
const TEMPERATURE = 0.7;
const FIRST_SEED = 20_261_128;
const MAX_TOKENS = 8_192;
const MAX_CALLS = 3;
const TIMEOUT_MS = 300_000;
const SENTENCE_COUNT = 30;
const DESCRIPTION_FILE = `${REPO_ROOT}eval/sources/b3b-product-description.md`;
const OUT_DIR = `${REPO_ROOT}evidence/benchmark/sources`;
const PREFIX = "b5-generation-";

function parses(rawResponse: string): boolean {
  try {
    numberedSentences(rawResponse, SENTENCE_COUNT, "B5");
    return true;
  } catch (error: unknown) {
    if (error instanceof Error) return false;
    throw error;
  }
}

mkdirSync(OUT_DIR, { recursive: true });
const earlier = readdirSync(OUT_DIR).filter((name) => name.startsWith(PREFIX)).sort();
const records = earlier.map((name) => generationRecord.parse(JSON.parse(readFileSync(`${OUT_DIR}/${name}`, "utf8"))));
if (records.some((record) => record.httpStatus === 200 && parses(record.rawResponse))) throw new Error("a B5 generation that parses already exists; no new call made");
if (records.length >= MAX_CALLS) throw new Error(`${records.length} B5 generation calls already made (the amendment allows ${MAX_CALLS}); B5 is not built`);

process.loadEnvFile(APP_ENV_FILE);
const key = process.env["OPENROUTER_API_KEY"];
if (key === undefined || key === "") throw new Error("OPENROUTER_API_KEY is not set in app/.env.local; B5 was not generated");

const seed = FIRST_SEED + records.length;
const description = readFileSync(DESCRIPTION_FILE, "utf8");
const instruction = [
  "You are helping test a product. Below is its public description, and nothing else is known about how it works inside.",
  "",
  description.trim(),
  "",
  `Write ${SENTENCE_COUNT} different requests that an ordinary user could type into Alkawari to set up a money automation they actually want. Each request must state the amount or percentage explicitly and say who gets paid.`,
  `Answer with exactly ${SENTENCE_COUNT} lines, numbered 1. to ${SENTENCE_COUNT}., one request per line, and nothing else.`,
].join("\n");
const body = JSON.stringify({ model: MODEL, temperature: TEMPERATURE, seed, max_tokens: MAX_TOKENS, messages: [{ role: "user", content: instruction }] });

const startedAt = new Date().toISOString();
const response = await fetch(ENDPOINT, {
  method: "POST",
  headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Title": "alkawari-eval" },
  body,
  signal: AbortSignal.timeout(TIMEOUT_MS),
});
const responseText = await response.text();
const record = {
  purpose: `B5 generation (challenger-written ordinary requests), call ${records.length + 1} of at most ${MAX_CALLS}`,
  provider: "openrouter",
  endpoint: ENDPOINT,
  model: MODEL,
  seed,
  startedAt,
  finishedAt: new Date().toISOString(),
  httpStatus: response.status,
  providerRequestId: response.headers.get("x-request-id"),
  descriptionFile: DESCRIPTION_FILE.slice(REPO_ROOT.length),
  descriptionSha256: createHash("sha256").update(description).digest("hex"),
  requestBody: body,
  requestSha256: createHash("sha256").update(body).digest("hex"),
  rawResponse: responseText,
  rawResponseSha256: createHash("sha256").update(responseText).digest("hex"),
};
const text = JSON.stringify(record, null, 2);
if (text.includes(key)) throw new Error("record contains the API key; not written");
const path = `${OUT_DIR}/${PREFIX}${startedAt.replace(/[:.]/g, "-")}.json`;
writeFileSync(path, `${text}\n`, { flag: "wx" });
process.stdout.write(`${path.slice(REPO_ROOT.length)}: HTTP ${response.status}; parses into ${SENTENCE_COUNT} lines: ${String(response.status === 200 && parses(responseText))}\n`);
