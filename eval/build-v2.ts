import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { b2SampleIds, idHash } from "./lib/b2Sample.ts";
import { BENCH_CONTEXT } from "./lib/benchContext.ts";
import { loadFrozenSet } from "./lib/frozenSets.ts";
import { loadLabels } from "./lib/labels.ts";
import { REPO_ROOT } from "./lib/paths.ts";
import { generationRecord, numberedSentences } from "./lib/sources.ts";

const B5_COUNT = 30;
const ID_DIGITS = 2;
const SOURCES = "evidence/benchmark/sources";
const b2Item = z.object({ id: z.string(), text: z.string() }).loose();
const b2Set = z.object({ items: z.array(b2Item) }).loose();

function write(path: string, value: unknown): void {
  writeFileSync(`${REPO_ROOT}${path}`, `${JSON.stringify(value, null, 2)}\n`);
}

function csvCell(text: string): string {
  return `"${text.replaceAll('"', '""')}"`;
}

function b5Record(): { file: string; record: z.infer<typeof generationRecord>; sentences: string[] } {
  const files = readdirSync(`${REPO_ROOT}${SOURCES}`).filter((name) => name.startsWith("b5-generation-")).sort();
  for (const name of files) {
    const file = `${SOURCES}/${name}`;
    const record = generationRecord.parse(JSON.parse(readFileSync(`${REPO_ROOT}${file}`, "utf8")));
    if (record.httpStatus !== 200) continue;
    try {
      return { file, record, sentences: numberedSentences(record.rawResponse, B5_COUNT, "B5") };
    } catch (error: unknown) {
      if (!(error instanceof Error)) throw error;
    }
  }
  throw new Error(`none of the ${files.length} B5 generation records parses into ${B5_COUNT} numbered lines`);
}

const b5 = b5Record();
write("eval/sets/b5.json", {
  set: "b5", version: 1, benchmarkVersion: 2, authoredBy: `challenger model ${b5.record.model} (ordinary requests)`,
  generatedAt: b5.record.startedAt, model: b5.record.model, generationRecord: b5.file,
  productDescription: b5.record.descriptionFile, productDescriptionSha256: b5.record.descriptionSha256,
  note: "30 ordinary requests with explicit amounts and payees, generated once by the B3b challenger given only the public product description (EVAL_DESIGN v2 amendment), parsed from its raw reply without edits.",
  context: BENCH_CONTEXT,
  items: b5.sentences.map((text, index) => ({ id: `b5-${String(index + 1).padStart(ID_DIGITS, "0")}`, set: "b5", text })),
});

const frozenB2 = loadFrozenSet(REPO_ROOT, "b2");
const b2 = b2Set.parse(frozenB2.content);
const picked = b2SampleIds(b2.items.map((item) => item.id));
const byId = new Map(b2.items.map((item) => [item.id, item]));
write("eval/sets/b2-sample.json", {
  set: "b2-sample", version: 1, benchmarkVersion: 2, authoredBy: "other builders (verbatim), sampled from frozen B2",
  source: { path: frozenB2.path.slice(REPO_ROOT.length), sha256: frozenB2.sha256 },
  rule: "SHA-256 (lowercase hex) of each B2 item ID's UTF-8 bytes, sorted ascending, first 60 (EVAL_DESIGN v2 amendment). Items copied unchanged.",
  context: BENCH_CONTEXT,
  items: picked.map((id) => ({ ...byId.get(id), sampleKey: idHash(id) })),
});

const labels = loadLabels();
const v1 = new Map(labels.items.map((item) => [item.id, item]));
write("eval/labels/b2-sample.json", {
  version: 1, set: "b2-sample", benchmarkVersion: 2,
  stage: "copied: the v1 final labels (stage 2, after the oracle) of the 60 sampled items, unchanged",
  source: { path: "eval/labels/labels.json", sha256: frozenB2.labelsSha256 },
  items: picked.map((id) => {
    const item = v1.get(id);
    if (item === undefined) throw new Error(`v1 labels have no ${id}`);
    return item;
  }),
});

writeFileSync(`${REPO_ROOT}eval/labels/b5-blind-sheet.csv`, `${["id,sentence", ...b5.sentences.map((text, index) => [`b5-${String(index + 1).padStart(ID_DIGITS, "0")}`, text].map(csvCell).join(","))].join("\n")}\n`);
process.stdout.write(`b5 ${b5.sentences.length} from ${b5.file}; b2-sample ${picked.length} of ${b2.items.length}; first ${picked.slice(0, 3).join(", ")}\n`);
