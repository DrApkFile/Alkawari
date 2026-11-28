import { readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { MANIFEST_PATH, manifestSchema, sha256File, type Manifest, type V2SetName } from "./lib/frozenSets.ts";
import { REPO_ROOT } from "./lib/paths.ts";

const FREEZE_ID = z.string().regex(/^v2[a-z]$/).parse(process.argv[2]);
const names = z.array(z.enum(["b5", "b2-sample", "b4"])).min(1).parse(process.argv.slice(3));
const withItems = z.object({ items: z.array(z.unknown()) });
const V2_NOTE = "Benchmark v2 (EVAL_DESIGN v2 amendment, D32). v1 fields above are unchanged. Each freeze lists its sets with the SHA-256 of the set and of its own labels file; eval/run.ts refuses a v2 set until a freeze names it, and refuses any byte change after.";

function entry(name: V2SetName) {
  const path = `eval/sets/${name}.json`;
  const labels = `eval/labels/${name}.json`;
  const items = withItems.parse(JSON.parse(readFileSync(`${REPO_ROOT}${path}`, "utf8"))).items.length;
  return { path, sha256: sha256File(`${REPO_ROOT}${path}`), items, labels: { path: labels, sha256: sha256File(`${REPO_ROOT}${labels}`) } };
}

const before = readFileSync(`${REPO_ROOT}${MANIFEST_PATH}`, "utf8");
const manifest: Manifest = manifestSchema.parse(JSON.parse(before));
const freezes = manifest.v2?.freezes ?? [];
for (const name of names) if (freezes.some((freeze) => freeze.sets[name] !== undefined)) throw new Error(`${name} is already frozen; a change is a new benchmark version`);
if (freezes.some((freeze) => freeze.freezeId === FREEZE_ID)) throw new Error(`freeze ${FREEZE_ID} already exists`);
const freeze = {
  freezeId: FREEZE_ID,
  frozenAt: new Date().toISOString(),
  note: `Freeze ${FREEZE_ID}: ${names.join(", ")}. Written before any planner call on these sets; the commit order proves it.`,
  sets: Object.fromEntries(names.map((name) => [name, entry(name)])),
};
const next = manifestSchema.parse({ ...manifest, v2: { note: V2_NOTE, freezes: [...freezes, freeze] } });
const v1Fields = (value: Manifest): string => JSON.stringify([value.manifestVersion, value.frozenAt, value.note, value.sets, value.labels]);
if (v1Fields(next) !== v1Fields(manifest)) throw new Error("the v1 fields of the manifest would change; refusing");
writeFileSync(`${REPO_ROOT}${MANIFEST_PATH}`, `${JSON.stringify(next, null, 2)}\n`);
process.stdout.write(`${MANIFEST_PATH}: freeze ${FREEZE_ID}: ${names.map((name) => `${name} ${freeze.sets[name]?.items ?? 0}`).join(", ")}\n`);
