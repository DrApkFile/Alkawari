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
    scannedFrom: contiguous.at(-1)?.fromBlock ?? null,
    scannedTo: contiguous.at(0)?.toBlock ?? null,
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
