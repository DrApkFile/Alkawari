import { z } from "zod";
import type { Hex } from "viem";
import raw from "../../../../../evidence/last-run.json" with { type: "json" };

const hex = z.string().regex(/^0x[0-9a-fA-F]+$/).transform((value) => value as Hex);
const uint = z.string().regex(/^\d+$/).transform((value) => BigInt(value));

const anchorSchema = z.strictObject({
  kind: z.literal("last-run-anchor"),
  note: z.string(),
  generatedAt: z.string(),
  gitCommit: z.string(),
  deployment: z.number().int().positive(),
  receiptsRead: z.number().int().positive(),
  lasna: z.strictObject({ block: uint, tx: hex }),
  runs: z.array(z.strictObject({ chainId: z.number().int(), block: uint, timestamp: uint, tx: hex, ruleId: uint, triggerKey: hex, amount: uint })).min(1),
});

export type RunAnchor = z.infer<typeof anchorSchema>;
export type AnchorRun = RunAnchor["runs"][number];

export function parseAnchor(input: unknown): RunAnchor | null {
  const parsed = anchorSchema.safeParse(input);
  return parsed.success ? parsed.data : null;
}

export const LAST_RUN_ANCHOR = parseAnchor(raw);
