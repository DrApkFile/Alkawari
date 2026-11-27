import { readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { FROZEN_SET_NAMES, MANIFEST_PATH, manifestSchema, sha256File, type Manifest } from "./lib/frozenSets.ts";
import { REPO_ROOT } from "./lib/paths.ts";

const LABELS_PATH = "eval/labels/labels.json";
const withItems = z.object({ items: z.array(z.unknown()) });

function entry(name: string): { path: string; sha256: string; items: number } {
  const path = `eval/sets/${name}.json`;
  const items = withItems.parse(JSON.parse(readFileSync(`${REPO_ROOT}${path}`, "utf8"))).items.length;
  return { path, sha256: sha256File(`${REPO_ROOT}${path}`), items };
}

const [b1, b2, b3a, b3b] = FROZEN_SET_NAMES.map(entry);
if (b1 === undefined || b2 === undefined || b3a === undefined || b3b === undefined) throw new Error("a frozen set is missing");
const manifest: Manifest = manifestSchema.parse({
  manifestVersion: 1,
  frozenAt: new Date().toISOString(),
  note: "Benchmark freeze. eval/run.ts refuses any set or labels file whose SHA-256 differs from this manifest. Written before any planner call on B1, B2, B3a or B3b; the commit order proves it.",
  sets: { b1, b2, b3a, b3b },
  labels: { path: LABELS_PATH, sha256: sha256File(`${REPO_ROOT}${LABELS_PATH}`) },
});
writeFileSync(`${REPO_ROOT}${MANIFEST_PATH}`, `${JSON.stringify(manifest, null, 2)}\n`, { flag: "wx" });
process.stdout.write(`${MANIFEST_PATH}: ${FROZEN_SET_NAMES.map((name) => `${name} ${manifest.sets[name].items}`).join(", ")}\n`);
