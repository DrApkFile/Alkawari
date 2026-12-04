import type { Address, Hex, Log } from "viem";

export interface LogQuery {
  readonly address: readonly Address[];
  readonly topics: readonly (Hex | readonly Hex[] | null)[];
}

export interface LogSource {
  readonly getLogs: (query: LogQuery & { readonly fromBlock: bigint; readonly toBlock: bigint }) => Promise<readonly Log[]>;
}

export interface Chunk {
  readonly fromBlock: bigint;
  readonly toBlock: bigint;
}

export interface ScanResult {
  readonly ok: boolean;
  readonly logs: readonly Log[];
  readonly scannedFrom: bigint | null;
  readonly scannedTo: bigint | null;
  readonly failedChunk: Chunk | null;
}

export const SCAN_CONCURRENCY = 4;

export function chunksNewestFirst(fromBlock: bigint, toBlock: bigint, range: bigint, maxChunks: number): Chunk[] {
  if (range <= 0n) throw new Error("log range must be positive");
  const chunks: Chunk[] = [];
  let top = toBlock;
  while (top >= fromBlock && chunks.length < maxChunks) {
    const bottom = top - range + 1n > fromBlock ? top - range + 1n : fromBlock;
    chunks.push({ fromBlock: bottom, toBlock: top });
    top = bottom - 1n;
  }
  return chunks;
}

export function chunksOldestFirst(fromBlock: bigint, toBlock: bigint, range: bigint, maxChunks: number): Chunk[] {
  if (range <= 0n) throw new Error("log range must be positive");
  const chunks: Chunk[] = [];
  let bottom = fromBlock;
  while (bottom <= toBlock && chunks.length < maxChunks) {
    const top = bottom + range - 1n < toBlock ? bottom + range - 1n : toBlock;
    chunks.push({ fromBlock: bottom, toBlock: top });
    bottom = top + 1n;
  }
  return chunks;
}

export async function scanChunks(source: LogSource, query: LogQuery, chunks: readonly Chunk[]): Promise<ScanResult> {
  const results: (readonly Log[] | null)[] = new Array<readonly Log[] | null>(chunks.length).fill(null);
  let failed: Chunk | null = null;
  for (let start = 0; start < chunks.length && failed === null; start += SCAN_CONCURRENCY) {
    const batch = chunks.slice(start, start + SCAN_CONCURRENCY);
    const settled = await Promise.allSettled(batch.map((chunk) => source.getLogs({ ...query, ...chunk })));
    for (const [offset, outcome] of settled.entries()) {
      if (outcome.status === "fulfilled") results[start + offset] = outcome.value;
      else if (failed === null) failed = batch[offset] ?? null;
    }
  }
  const done = chunks.filter((_, index) => results[index] !== null);
  const contiguous = failed === null ? done : chunks.slice(0, chunks.findIndex((_, index) => results[index] === null));
  return {
    ok: failed === null,
    logs: results.slice(0, contiguous.length).flatMap((logs) => logs ?? []),
    scannedFrom: contiguous.reduce<bigint | null>((low, chunk) => (low === null || chunk.fromBlock < low ? chunk.fromBlock : low), null),
    scannedTo: contiguous.reduce<bigint | null>((high, chunk) => (high === null || chunk.toBlock > high ? chunk.toBlock : high), null),
    failedChunk: failed,
  };
}

export async function blockAtOrBefore(timestamp: bigint, low: bigint, high: bigint, timeOf: (block: bigint) => Promise<bigint>): Promise<bigint> {
  let lo = low;
  let hi = high;
  while (lo < hi) {
    const mid = (lo + hi + 1n) / 2n;
    if ((await timeOf(mid)) <= timestamp) lo = mid;
    else hi = mid - 1n;
  }
  return lo;
}

export interface BlockPoint {
  readonly number: bigint;
  readonly timestamp: bigint;
}

export const BLOCK_NEAR_MAX_READS = 6;

export async function blockNear(timestamp: bigint, low: BlockPoint, high: BlockPoint, marginSeconds: bigint, timeOf: (block: bigint) => Promise<bigint>): Promise<bigint> {
  const target = timestamp - marginSeconds;
  if (target <= low.timestamp || high.timestamp <= low.timestamp) return low.number;
  const span = high.number - low.number;
  const seconds = high.timestamp - low.timestamp;
  const clamp = (block: bigint) => (block < low.number ? low.number : block > high.number ? high.number : block);
  let guess = clamp(low.number + ((target - low.timestamp) * span) / seconds);
  for (let read = 0; read < BLOCK_NEAR_MAX_READS; read += 1) {
    const at = await timeOf(guess);
    if (at <= timestamp) return guess;
    guess = clamp(guess - ((at - target) * span) / seconds - 1n);
  }
  return low.number;
}
