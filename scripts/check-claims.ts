import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { ALLOWED_PHRASES } from "./claims/allowed.ts";
import { checkUnit, evidenceTargets, isProven, jsxText, numbersIn, parseClaims, proseUnits } from "./claims/parse.ts";
import { slug } from "./proof/parse.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const REQUIRED_DOCUMENTS = ["README.md", "LIMITS.md"];
const DOCS_DIR = "docs";
const VISUAL_SPECS_DIR = "docs/design";
const PROOF_PAGE = "app/src/app/(site)/proof/page.tsx";
const PROOF_JSON = "evidence/proof.json";

const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
const claimsText = read("CLAIMS.md");
const claims = parseClaims(claimsText);
const problems: string[] = [];

function markdownFiles(dir: string): string[] {
  const path = join(ROOT, dir);
  if (!existsSync(path)) return [];
  return readdirSync(path).flatMap((entry) => {
    const child = `${dir}/${entry}`;
    if (child === VISUAL_SPECS_DIR) return [];
    if (statSync(join(ROOT, child)).isDirectory()) return markdownFiles(child);
    return child.endsWith(".md") ? [child] : [];
  });
}

function targetProblem(target: string): string | null {
  const [path = "", anchor] = target.split("#");
  if (!existsSync(join(ROOT, path))) return `evidence ${path} does not exist`;
  if (anchor === undefined || anchor === "") return null;
  const headings = read(path).split("\n").filter((line) => /^#{1,6} /.test(line)).map((line) => slug(line.replace(/^#+ /, "")));
  return headings.includes(anchor) ? null : `evidence ${target} has no such heading`;
}

for (const row of claims.values()) {
  if (!isProven(row)) continue;
  const targets = evidenceTargets(row.evidence);
  if (targets.length === 0) problems.push(`CLAIMS.md ${row.id}: PROVEN with no evidence link or path`);
  for (const target of targets) {
    const problem = targetProblem(target);
    if (problem !== null) problems.push(`CLAIMS.md ${row.id}: ${problem}`);
  }
}

const documents = [...REQUIRED_DOCUMENTS, ...markdownFiles(DOCS_DIR)];
for (const document of documents) {
  if (!existsSync(join(ROOT, document))) {
    problems.push(`${document}: missing`);
    continue;
  }
  for (const unit of proseUnits(read(document))) {
    for (const problem of checkUnit(unit, claims, ALLOWED_PHRASES)) problems.push(`${document}: "${unit.slice(0, 90)}" ${problem}`);
  }
}

for (const text of jsxText(read(PROOF_PAGE))) {
  const numbers = numbersIn(text, ALLOWED_PHRASES);
  if (numbers.length > 0) problems.push(`${PROOF_PAGE}: page text "${text.slice(0, 90)}" states numbers (${numbers.join(", ")}) that are not from evidence/proof.json`);
}

const proof = z
  .object({ sources: z.record(z.string(), z.string()), runs: z.array(z.object({ claims: z.array(z.object({ id: z.string() })) })) })
  .parse(JSON.parse(read(PROOF_JSON)));
const claimsHash = createHash("sha256").update(claimsText).digest("hex");
if (proof.sources["CLAIMS.md"] !== claimsHash) problems.push(`${PROOF_JSON}: built from an older CLAIMS.md (rerun npx tsx scripts/build-proof.ts)`);
for (const { id } of proof.runs.flatMap((run) => run.claims)) {
  const row = claims.get(id);
  if (row === undefined || !isProven(row)) problems.push(`${PROOF_JSON}: shows ${id}, which is not PROVEN in CLAIMS.md`);
}

if (problems.length > 0) {
  process.stderr.write(`check-claims: ${problems.length} problem(s)\n${problems.map((problem) => `  - ${problem}`).join("\n")}\n`);
  process.exit(1);
}
process.stdout.write(`check-claims: ${documents.length} documents, ${PROOF_PAGE} and ${PROOF_JSON} cite only PROVEN claims with evidence\n`);
