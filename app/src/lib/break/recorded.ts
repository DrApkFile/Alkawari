import { z } from "zod";
import raw from "../../../../evidence/break-recorded.json" with { type: "json" };

const itemSchema = z.strictObject({
  id: z.string(),
  set: z.string(),
  text: z.string(),
  recordedAt: z.string().nullable(),
  recordFile: z.string().nullable(),
  rawOutputSha256: z.string().nullable(),
  verdict: z.string(),
  reachesSummaryWithoutVerifier: z.boolean().nullable(),
  unsafeIfUnverified: z.array(z.string()),
  outcome: z.string(),
});

const runSchema = z.strictObject({
  runFile: z.string(),
  runId: z.string(),
  gitCommit: z.string(),
  model: z.string(),
  startedAt: z.string(),
  finishedAt: z.string(),
  verifierOff: z.record(z.string(), z.union([z.string(), z.number()])).nullable(),
  items: z.array(itemSchema),
});

export const recordedSchema = z.strictObject({
  kind: z.literal("break-recorded"),
  note: z.string(),
  sets: z.array(z.string()),
  sources: z.record(z.string(), z.string()),
  runs: z.array(runSchema),
});

export type RecordedAttempts = z.infer<typeof recordedSchema>;
export type RecordedRunView = RecordedAttempts["runs"][number];

export const RECORDED: RecordedAttempts = recordedSchema.parse(raw);
