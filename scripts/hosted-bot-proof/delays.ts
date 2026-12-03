import { z } from "zod";

export const sentRowSchema = z.strictObject({
  event_key: z.string().regex(/^\d+:0x[0-9a-f]{64}:\d+$/),
  chain_id: z.number().int(),
  block_number: z.number().int(),
  block_timestamp: z.number().int(),
  sent_at_ms: z.number().int(),
  message_id: z.number().int(),
});

export type SentRow = z.infer<typeof sentRowSchema>;

const wranglerOutput = z.array(z.object({ results: z.array(z.unknown()), success: z.boolean() }).loose());

export function parseWranglerRows(stdout: string): SentRow[] {
  const outputs = wranglerOutput.parse(JSON.parse(stdout));
  return outputs.flatMap((output) => output.results.map((row) => sentRowSchema.parse(row)));
}

export interface ChainFacts {
  readonly status: "success" | "reverted" | "not_found";
  readonly blockNumber: bigint | null;
  readonly blockTimestamp: bigint | null;
}

export interface Delivery {
  readonly eventKey: string;
  readonly chainId: number;
  readonly txHash: string;
  readonly blockNumber: number;
  readonly loggedBlockTimestamp: number;
  readonly chainBlockTimestamp: string | null;
  readonly timestampsAgree: boolean;
  readonly txStatus: ChainFacts["status"];
  readonly sentAt: string;
  readonly delaySeconds: number;
  readonly delivered: boolean;
}

export function delivery(row: SentRow, facts: ChainFacts): Delivery {
  const txHash = row.event_key.split(":")[1] ?? "";
  return {
    eventKey: row.event_key,
    chainId: row.chain_id,
    txHash,
    blockNumber: row.block_number,
    loggedBlockTimestamp: row.block_timestamp,
    chainBlockTimestamp: facts.blockTimestamp === null ? null : facts.blockTimestamp.toString(),
    timestampsAgree: facts.blockTimestamp !== null && facts.blockTimestamp === BigInt(row.block_timestamp) && facts.blockNumber === BigInt(row.block_number),
    txStatus: facts.status,
    sentAt: new Date(row.sent_at_ms).toISOString(),
    delaySeconds: (row.sent_at_ms - row.block_timestamp * 1_000) / 1_000,
    delivered: row.message_id > 0,
  };
}

export interface DelaySummary {
  readonly n: number;
  readonly minSeconds: number | null;
  readonly medianSeconds: number | null;
  readonly maxSeconds: number | null;
}

export function summarize(deliveries: readonly Delivery[]): DelaySummary {
  const delays = deliveries.filter((item) => item.delivered && item.timestampsAgree).map((item) => item.delaySeconds).sort((a, b) => a - b);
  const n = delays.length;
  if (n === 0) return { n, minSeconds: null, medianSeconds: null, maxSeconds: null };
  const middle = Math.floor(n / 2);
  const median = n % 2 === 1 ? delays[middle] ?? null : ((delays[middle - 1] ?? 0) + (delays[middle] ?? 0)) / 2;
  return { n, minSeconds: delays[0] ?? null, medianSeconds: median, maxSeconds: delays[n - 1] ?? null };
}
