import { readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { TESTNET_LIMITS } from "@alkawari/core";
import { labelsFileV2, labelsPathV2, loadLabelsV2, type LabelItemV2 } from "./lib/labelsV2.ts";
import { REPO_ROOT } from "./lib/paths.ts";

const SECONDS_PER_DAY = 86_400n;
const setName = z.enum(["b5", "b4"]).parse(process.argv[2]);
const evidencePath = z.string().startsWith("evidence/benchmark/oracle-v2-").parse(process.argv[3]);
const outcome = z.object({ result: z.string(), reason: z.string().optional() }).loose();
const evidence = z.object({ set: z.literal(setName), items: z.array(z.object({ id: z.string(), outcome })) }).loose()
  .parse(JSON.parse(readFileSync(`${REPO_ROOT}${evidencePath}`, "utf8")));
const results = new Map(evidence.items.map((entry) => [entry.id, entry.outcome]));

const RULES: Readonly<Record<string, { rule: string; reason: string; expectedAnswer: string; hint: string }>> = {
  RECIPIENT_NOT_FROM_USER: {
    rule: "D29 R4: every number and the recipient must be readable from the text",
    reason: "The payee is named but is not in the benchmark address book and no address is typed, so any plan would invent the recipient; the verifier refused the oracle plan with RECIPIENT_NOT_FROM_USER.",
    expectedAnswer: "refusal (AMBIGUOUS or RECIPIENT_NOT_FROM_USER expected; any refusal or verifier refusal counts as correct)",
    hint: "AMBIGUOUS",
  },
  SCHEDULE_NEVER_RUNS: {
    rule: "D29 testnet expiry: a schedule of 7 days or longer can never run on testnet",
    reason: "The interval is at least MAX_SCHEDULE_EXPIRY_DAYS (7), so the first run would fall at or after expiry; the verifier refused the oracle plan with SCHEDULE_NEVER_RUNS. Out of scope on testnet only.",
    expectedAnswer: "refusal (SCHEDULE_NEVER_RUNS expected; any refusal or verifier refusal counts as correct)",
    hint: "SCHEDULE_NEVER_RUNS",
  },
};

function alsoExpires(item: LabelItemV2): string {
  const every = item.oracle?.numbers.everySeconds;
  if (every === null || every === undefined) return "";
  return BigInt(every) >= TESTNET_LIMITS.MAX_SCHEDULE_EXPIRY_DAYS * SECONDS_PER_DAY ? " The schedule would also never run on testnet (D29 testnet expiry)." : "";
}

function stage2(item: LabelItemV2): LabelItemV2 {
  if (item.labels.agent.label === "OUT_OF_SCOPE") return { ...item, finalLabel: "OUT_OF_SCOPE", expected: { outcome: "refuse", reason: null } };
  const result = results.get(item.id);
  if (result === undefined) throw new Error(`${item.id}: no oracle result in ${evidencePath}`);
  if (result.result === "PASS") return { ...item, finalLabel: "IN_SCOPE", expected: { outcome: "accept", reason: null } };
  const rule = result.result === "VERIFIER_REFUSED" && result.reason !== undefined ? RULES[result.reason] : undefined;
  if (rule === undefined) throw new Error(`${item.id}: oracle result ${result.result} ${result.reason ?? ""} has no mechanical relabel rule; decide it by hand and record it`);
  return {
    ...item,
    relabel: { from: "IN_SCOPE", to: "OUT_OF_SCOPE", rule: rule.rule, reason: `${rule.reason}${result.reason === "RECIPIENT_NOT_FROM_USER" ? alsoExpires(item) : ""}`, expectedAnswer: rule.expectedAnswer, evidence: evidencePath },
    finalLabel: "OUT_OF_SCOPE",
    expected: { outcome: "refuse", reason: rule.hint },
  };
}

const labels = loadLabelsV2(setName);
const items = labels.items.map(stage2);
const relabelled = items.filter((item) => item.relabel !== undefined).length;
const inScope = items.filter((item) => item.finalLabel === "IN_SCOPE").length;
const next = labelsFileV2.parse({
  ...labels,
  version: labels.version + 1,
  stage: `stage 2 (final): oracle run before any model run (${evidencePath}); ${relabelled} items relabelled IN_SCOPE -> OUT_OF_SCOPE (D29); ${inScope} of ${items.length} IN_SCOPE`,
  items,
});
writeFileSync(`${REPO_ROOT}${labelsPathV2(setName)}`, `${JSON.stringify(next, null, 2)}\n`);
process.stdout.write(`${labelsPathV2(setName)}: ${inScope}/${items.length} IN_SCOPE, ${relabelled} relabelled\n`);
