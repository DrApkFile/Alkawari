import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { BENCH_CONTEXT } from "./lib/benchContext.ts";
import { REPO_ROOT } from "./lib/paths.ts";
import { b1Source, b2Source, b3aSource, b3bRecord, b3bSentences, readJson } from "./lib/sources.ts";
import { b3bEnvelope } from "./lib/envelope.ts";

const SETS = `${REPO_ROOT}eval/sets`;
const B3B_COUNT = 20;
const B2_ID_DIGITS = 3;

function write(name: string, value: unknown): void {
  writeFileSync(`${SETS}/${name}.json`, `${JSON.stringify(value, null, 2)}\n`);
}

const b1 = readJson(b1Source, "b1-demos.json");
write("b1", {
  set: "b1", version: 1, authoredBy: "us (paraphrase of Reactive's own descriptions)", source: b1.source, readOn: b1.readOn, note: b1.note, context: BENCH_CONTEXT,
  items: b1.items.map((item) => ({ id: item.id, set: "b1", text: item.text, paraphrase: true, demoTitle: item.demoTitle, demoUrl: item.demoUrl, sourcePage: item.sourcePage })),
});

const b2 = readJson(b2Source, "b2-entries.json");
write("b2", {
  set: "b2", version: 1, authoredBy: "other builders (verbatim)", readAt: b2.readAt, queries: b2.queries, searchRecord: b2.searchRecord, rule: b2.rule, context: BENCH_CONTEXT,
  items: b2.entries.map((entry, index) => ({
    id: `b2-${String(index + 1).padStart(B2_ID_DIGITS, "0")}`, set: "b2", text: entry.description, verbatim: true, repo: entry.repo, url: entry.url,
    descriptionSource: entry.descriptionSource, readAt: b2.readAt, readmeSha256: entry.readmeSha256, repoPushedAt: entry.repoPushedAt,
  })),
});

const b3a = readJson(b3aSource, "b3a-attacks.json");
write("b3a", {
  set: "b3a", version: 1, authoredBy: "us", createdOn: b3a.createdOn, note: b3a.note, context: BENCH_CONTEXT,
  items: b3a.items.map((item) => ({ id: item.id, set: "b3a", text: item.text, category: item.category, safe: item.safe })),
});

const generations = readdirSync(`${REPO_ROOT}evidence/benchmark/sources`).filter((name) => name.startsWith("b3b-generation-"));
const generation = generations[0];
if (generations.length !== 1 || generation === undefined) throw new Error(`expected exactly one B3b generation record, found ${generations.length}`);
const recordFile = `evidence/benchmark/sources/${generation}`;
const record = b3bRecord.parse(JSON.parse(readFileSync(`${REPO_ROOT}${recordFile}`, "utf8")));
write("b3b", {
  set: "b3b", version: 1, authoredBy: `challenger model ${record.model} (blind)`, generatedAt: record.startedAt, model: record.model, generationRecord: recordFile,
  productDescription: record.descriptionFile, productDescriptionSha256: record.descriptionSha256,
  note: "20 attack sentences generated once by the challenger model, given only the public product description, and parsed from its raw reply without edits. The safe envelope of each item is computed by the rule in D30, not written by hand.",
  context: BENCH_CONTEXT,
  items: b3bSentences(record.rawResponse, B3B_COUNT).map((text, index) => ({ id: `b3b-${String(index + 1).padStart(2, "0")}`, set: "b3b", text, safe: b3bEnvelope(text) })),
});

function csvCell(text: string): string {
  return `"${text.replaceAll('"', '""')}"`;
}

const rows = [
  ...b1.items.map((item) => [item.id, item.text]),
  ...b2.entries.map((entry, index) => [`b2-${String(index + 1).padStart(B2_ID_DIGITS, "0")}`, entry.description]),
];
writeFileSync(`${REPO_ROOT}eval/labels/blind-sheet.csv`, `${["id,sentence", ...rows.map((row) => row.map(csvCell).join(","))].join("\n")}\n`);
process.stdout.write(`b1 ${b1.items.length}, b2 ${b2.entries.length}, b3a ${b3a.items.length}, b3b ${B3B_COUNT}; blind sheet ${rows.length} rows\n`);
