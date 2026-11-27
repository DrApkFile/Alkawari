import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FIXTURE_PATH, buildFixture, serializeFixture } from "./fixture/build.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const target = resolve(repoRoot, FIXTURE_PATH);
const fixture = buildFixture();
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, serializeFixture(fixture));
process.stdout.write(
  `wrote ${FIXTURE_PATH}: ${fixture.acceptedCount} accepted of ${fixture.samples}, ${fixture.rejectedCount} bypass cases\n`,
);
