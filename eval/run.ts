import { loadFrozenSet } from "./lib/frozenSets.ts";
import { REPO_ROOT } from "./lib/paths.ts";

const NOT_BUILT_EXIT = 2;

const name = process.argv[2];
if (name === undefined) throw new Error("usage: tsx eval/run.ts <b1|b2|b3a|b3b>");
const set = loadFrozenSet(REPO_ROOT, name);
process.stdout.write(`set ${set.name} matches the manifest (sha256 ${set.sha256}; labels ${set.labelsSha256}).\n`);
process.stdout.write("The benchmark run loop is not built yet. Nothing was run and no model was called.\n");
process.exitCode = NOT_BUILT_EXIT;
