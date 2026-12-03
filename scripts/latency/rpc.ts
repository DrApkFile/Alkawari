import { z } from "zod";

const hex = z.string().regex(/^0x[0-9a-fA-F]*$/);

const logSchema = z.object({
  address: hex,
  topics: z.array(hex),
  data: hex,
  blockNumber: hex,
  transactionHash: hex,
});

const blockSchema = z.object({ number: hex, timestamp: hex, timestampMs: hex.optional() });

const receiptSchema = z.object({
  status: hex,
  blockNumber: hex,
  logs: z.array(logSchema),
  refTx: hex.optional(),
  refChainId: hex.optional(),
});

const replySchema = z.union([
  z.object({ jsonrpc: z.literal("2.0"), id: z.number(), result: z.unknown() }),
  z.object({ jsonrpc: z.literal("2.0"), id: z.number(), error: z.object({ code: z.number(), message: z.string() }) }),
]);

export type RpcLog = z.infer<typeof logSchema>;
export type RpcReceipt = z.infer<typeof receiptSchema>;

export interface BlockTime {
  readonly number: bigint;
  readonly seconds: bigint;
  readonly ms: bigint | null;
}

const RETRIES = 3;
const RETRY_WAIT_MS = 1_500;
const MAX_LOG_RANGE = 100n;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class Rpc {
  private nextId = 1;
  private readonly blocks = new Map<bigint, BlockTime>();

  constructor(readonly url: string) {}

  private async call(method: string, params: readonly unknown[]): Promise<unknown> {
    let lastError: unknown = null;
    for (let attempt = 0; attempt < RETRIES; attempt += 1) {
      try {
        const response = await fetch(this.url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: this.nextId++, method, params }),
        });
        if (!response.ok) throw new Error(`${this.url} ${method}: HTTP ${response.status}`);
        const reply = replySchema.parse(await response.json());
        if ("error" in reply) throw new Error(`${this.url} ${method}: ${reply.error.message}`);
        return reply.result;
      } catch (error) {
        lastError = error;
        await wait(RETRY_WAIT_MS * (attempt + 1));
      }
    }
    throw lastError instanceof Error ? lastError : new Error(`${this.url} ${method} failed`);
  }

  async receipt(hash: string): Promise<RpcReceipt> {
    const result = await this.call("eth_getTransactionReceipt", [hash]);
    if (result === null) throw new Error(`${this.url}: no receipt for ${hash}`);
    return receiptSchema.parse(result);
  }

  async block(number: bigint): Promise<BlockTime> {
    const cached = this.blocks.get(number);
    if (cached !== undefined) return cached;
    const block = blockSchema.parse(await this.call("eth_getBlockByNumber", [`0x${number.toString(16)}`, false]));
    const time = { number, seconds: BigInt(block.timestamp), ms: block.timestampMs === undefined ? null : BigInt(block.timestampMs) };
    this.blocks.set(number, time);
    return time;
  }

  async latest(): Promise<bigint> {
    return BigInt(hex.parse(await this.call("eth_blockNumber", [])));
  }

  async blockAtOrAfter(seconds: bigint, low: bigint): Promise<bigint> {
    let lo = low;
    let hi = await this.latest();
    while (lo < hi) {
      const mid = (lo + hi) / 2n;
      if ((await this.block(mid)).seconds < seconds) lo = mid + 1n;
      else hi = mid;
    }
    return lo;
  }

  async logs(filter: { address: string; topics: readonly (string | readonly string[] | null)[]; fromBlock: bigint; toBlock: bigint }): Promise<RpcLog[]> {
    const found: RpcLog[] = [];
    for (let from = filter.fromBlock; from <= filter.toBlock; from += MAX_LOG_RANGE) {
      const end = from + MAX_LOG_RANGE - 1n;
      const to = end < filter.toBlock ? end : filter.toBlock;
      const result = await this.call("eth_getLogs", [
        { address: filter.address, topics: filter.topics, fromBlock: `0x${from.toString(16)}`, toBlock: `0x${to.toString(16)}` },
      ]);
      found.push(...z.array(logSchema).parse(result));
    }
    return found;
  }
}
