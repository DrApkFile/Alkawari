import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildRecorded } from "./break/recorded.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const RUN_DIRECTORY = "evidence/benchmark";
const OUT = "evidence/break-recorded.json";

const files = new Map<string, string>();
for (const name of readdirSync(`${ROOT}${RUN_DIRECTORY}`)) {
  if (/^run-[^/]+\.json$/.test(name)) files.set(`${RUN_DIRECTORY}/${name}`, readFileSync(`${ROOT}${RUN_DIRECTORY}/${name}`, "utf8"));
}
const recorded = buildRecorded(files);
writeFileSync(`${ROOT}${OUT}`, `${JSON.stringify(recorded, null, 2)}\n`);
console.log(`wrote ${OUT}: ${String(recorded.runs.length)} runs with B3a/B3b items from ${String(files.size)} run files`);
