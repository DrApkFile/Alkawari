import { readFileSync } from "node:fs";
import { z } from "zod";
import { oracleSpecV2 } from "./oracleSpec.ts";
import { REPO_ROOT } from "./paths.ts";

const label = z.enum(["IN_SCOPE", "OUT_OF_SCOPE"]);
const judgement = z.strictObject({ label, clause: z.string().nullable(), rationale: z.string() });
const relabel = z.strictObject({ from: label, to: label, rule: z.string(), reason: z.string(), expectedAnswer: z.string(), evidence: z.string() });

export const labelItemV2 = z.strictObject({
  id: z.string(),
  set: z.enum(["b5", "b4"]),
  text: z.string(),
  labels: z.strictObject({ agent: judgement, human: judgement.nullable() }),
  oracle: oracleSpecV2.nullable(),
  relabel: relabel.optional(),
  finalLabel: label.optional(),
  expected: z.strictObject({ outcome: z.enum(["accept", "refuse"]), reason: z.string().nullable() }).optional(),
});
export type LabelItemV2 = z.infer<typeof labelItemV2>;

export const labelsFileV2 = z.strictObject({
  version: z.number().int(),
  set: z.enum(["b5", "b4"]),
  benchmarkVersion: z.literal(2),
  stage: z.string(),
  rule: z.string(),
  labelledOn: z.string(),
  labellers: z.record(z.string(), z.string()),
  note: z.string(),
  items: z.array(labelItemV2),
});
export type LabelsFileV2 = z.infer<typeof labelsFileV2>;

export function labelsPathV2(set: "b5" | "b4"): string {
  return `eval/labels/${set}.json`;
}

export function loadLabelsV2(set: "b5" | "b4"): LabelsFileV2 {
  return labelsFileV2.parse(JSON.parse(readFileSync(`${REPO_ROOT}${labelsPathV2(set)}`, "utf8")));
}
