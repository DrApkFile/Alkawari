import { z } from "zod";
import raw from "../../../evidence/latency.json" with { type: "json" };

const MS_PER_SECOND = 1000;

const stageSchema = z.strictObject({
  n: z.number().int().nonnegative(),
  medianMs: z.number().nullable(),
  minMs: z.number().nullable(),
  maxMs: z.number().nullable(),
  resolution: z.enum(["ms", "s"]),
});

const latencySchema = z.strictObject({
  kind: z.literal("latency"),
  note: z.string(),
  generatedAt: z.string(),
  gitCommit: z.string(),
  rpc: z.record(z.string(), z.string()),
  stages: z.strictObject({
    triggerToReaction: stageSchema,
    reactionToResult: stageSchema,
    triggerToResultSameChain: stageSchema,
    triggerToResultCrossChain: stageSchema,
  }),
});

export interface LatencyFigure {
  readonly text: string;
  readonly samples: number;
  readonly generatedAt: string;
}

export function sameChainMedian(input: unknown): LatencyFigure | null {
  const parsed = latencySchema.safeParse(input);
  if (!parsed.success) return null;
  const stage = parsed.data.stages.triggerToResultSameChain;
  if (stage.n === 0 || stage.medianMs === null) return null;
  return { text: `${(stage.medianMs / MS_PER_SECOND).toString()} s`, samples: stage.n, generatedAt: parsed.data.generatedAt };
}

export const SAME_CHAIN_MEDIAN = sameChainMedian(raw);
