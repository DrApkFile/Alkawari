import { readFileSync } from "node:fs";
import { z } from "zod";
import { REPO_ROOT } from "./paths.ts";

export const LABELS_FILE = `${REPO_ROOT}eval/labels/labels.json`;

const label = z.enum(["IN_SCOPE", "OUT_OF_SCOPE"]);
const judgement = z.strictObject({ label, clause: z.string().nullable(), rationale: z.string() });

export const oracleSpec = z.strictObject({
  expectedTrigger: z.enum(["token_received", "schedule"]),
  expectedAction: z.enum(["send_percent", "send_fixed", "notify"]),
  numbers: z.record(z.string(), z.union([z.string(), z.number(), z.null()])),
  recipient: z.unknown(),
  readFromText: z.string(),
  plan: z.unknown(),
});

const relabel = z.strictObject({ from: label, to: label, rule: z.string(), reason: z.string(), expectedAnswer: z.string(), evidence: z.string() });

const item = z.strictObject({
  id: z.string(),
  set: z.enum(["b1", "b2"]),
  labels: z.strictObject({ agent: judgement, human: judgement.nullable() }),
  oracle: oracleSpec.nullable(),
  relabel: relabel.optional(),
  finalLabel: label.optional(),
  expected: z.strictObject({ outcome: z.enum(["accept", "refuse"]), reason: z.string().nullable() }).optional(),
});

export const labelsFile = z.strictObject({
  version: z.number().int(),
  stage: z.string(),
  rule: z.string(),
  labelledOn: z.string(),
  labellers: z.record(z.string(), z.string()),
  note: z.string(),
  items: z.array(item),
});

export type LabelsFile = z.infer<typeof labelsFile>;
export type LabelItem = LabelsFile["items"][number];

export function loadLabels(): LabelsFile {
  return labelsFile.parse(JSON.parse(readFileSync(LABELS_FILE, "utf8")));
}
