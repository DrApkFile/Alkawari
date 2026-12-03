import { formatLog, type Address, type Hex, type Log } from "viem";
import { z } from "zod";
import type { Budget } from "./sql.ts";

export type FetchJson = (url: string, init: { readonly method: "POST"; readonly headers: Record<string, string>; readonly body: string }) => Promise<{ readonly status: number; readonly json: () => Promise<unknown> }>;

const hex = z.string().regex(/^0x[0-9a-fA-F]*$/);
const rawLog = z.object({
  address: hex, topics: z.array(hex), data: hex, blockNumber: hex, transactionHash: hex, logIndex: hex,
  blockHash: hex, transactionIndex: hex, removed: z.boolean().optional(), blockTimestamp: hex.optional(),
}).loose();
const rpcReply = z.object({ result: z.unknown().optional(), error: z.object({ code: z.number(), message: z.string() }).loose().optional() }).loose();
const blockReply = z.object({ timestamp: hex }).loose();

export interface ChainLogs {
  readonly logs: readonly Log[];
  readonly timestamps: ReadonlyMap<bigint, bigint>;
}

export interface Rpc {
  readonly blockNumber: (chainId: number) => Promise<bigint>;
  readonly logs: (chainId: number, address: Address, topics: readonly (Hex | null)[], from: bigint, to: bigint) => Promise<ChainLogs>;
  readonly call: (chainId: number, to: Address, data: Hex) => Promise<Hex>;
  readonly blockTimestamp: (chainId: number, block: bigint) => Promise<bigint>;
}

export class RpcFailure extends Error {
  override name = "RpcFailure";
}

const toHex = (value: bigint): Hex => `0x${value.toString(16)}`;

type Attempt = { readonly kind: "reply"; readonly status: number; readonly body: unknown } | { readonly kind: "retry"; readonly status: number };

const RETRY_STATUS = 429;
const SERVER_ERROR = 500;

async function attempt(fetcher: FetchJson, url: string, payload: string): Promise<Attempt> {
  let status = 0;
  try {
    const response = await fetcher(url, { method: "POST", headers: { "content-type": "application/json" }, body: payload });
    status = response.status;
    if (status === RETRY_STATUS || status >= SERVER_ERROR) return { kind: "retry", status };
    return { kind: "reply", status, body: await response.json() };
  } catch {
    return { kind: "retry", status };
  }
}

export function jsonRpc(urls: Readonly<Record<number, readonly string[]>>, fetcher: FetchJson, budget: Budget): Rpc {
  const request = async (chainId: number, method: string, params: readonly unknown[]): Promise<unknown> => {
    const list = urls[chainId] ?? [];
    if (list.length === 0) throw new RpcFailure(`no RPC for chain ${chainId}`);
    const payload = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });
    const seen: string[] = [];
    let answer: Attempt | null = null;
    for (const url of list) {
      budget.take();
      answer = await attempt(fetcher, url, payload);
      if (answer.kind === "reply") break;
      seen.push(answer.status === 0 ? "none" : String(answer.status));
    }
    if (answer === null || answer.kind === "retry") throw new RpcFailure(`${method} failed on every endpoint (HTTP ${seen.join(", ")})`);
    const { status, body } = answer;
    const reply = rpcReply.safeParse(body);
    const code = reply.success ? reply.data.error?.code : undefined;
    if (!reply.success || reply.data.error !== undefined || reply.data.result === undefined) throw new RpcFailure(`${method} failed (HTTP ${status}${code === undefined ? "" : `, RPC error ${code}`})`);
    return reply.data.result;
  };
  return {
    blockNumber: async (chainId) => BigInt(hex.parse(await request(chainId, "eth_blockNumber", []))),
    logs: async (chainId, address, topics, from, to) => {
      const raw = z.array(rawLog).parse(await request(chainId, "eth_getLogs", [{ address, topics, fromBlock: toHex(from), toBlock: toHex(to) }]));
      const timestamps = new Map<bigint, bigint>();
      for (const log of raw) if (log.blockTimestamp !== undefined) timestamps.set(BigInt(log.blockNumber), BigInt(log.blockTimestamp));
      return { logs: raw.map((log) => formatLog({ ...log, removed: log.removed ?? false } as Parameters<typeof formatLog>[0])), timestamps };
    },
    call: async (chainId, to, data) => hex.parse(await request(chainId, "eth_call", [{ to, data }, "latest"])) as Hex,
    blockTimestamp: async (chainId, block) => BigInt(blockReply.parse(await request(chainId, "eth_getBlockByNumber", [toHex(block), false])).timestamp),
  };
}
