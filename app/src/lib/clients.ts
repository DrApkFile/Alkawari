import { createPublicClient, formatLog, http, type Address, type PublicClient } from "viem";
import { chainInfo } from "./chains.ts";
import { WATCH_READ_ABI } from "./abi.ts";
import type { PreflightClient } from "./preflight.ts";
import type { WatchClient } from "./watchPreflight.ts";
import type { LogSource } from "./status/scan.ts";

const clients = new Map<number, PublicClient>();

export function publicClient(chainId: number): PublicClient {
  const existing = clients.get(chainId);
  if (existing !== undefined) return existing;
  const found = chainInfo(chainId);
  if (found === null) throw new Error(`no RPC for chain ${chainId}`);
  const client = createPublicClient({ chain: found.chain, transport: http(found.rpcUrl, { retryCount: 1 }) });
  clients.set(chainId, client);
  return client;
}

export function preflightClient(chainId: number): PreflightClient {
  const client = publicClient(chainId);
  return {
    latestBlock: async () => {
      const block = await client.getBlock({ blockTag: "latest" });
      return { number: block.number, timestamp: block.timestamp };
    },
    call: (tx) => client.call({ account: tx.account, to: tx.to, data: tx.data, blockNumber: tx.blockNumber, ...(tx.value === undefined ? {} : { value: tx.value }) }),
  };
}

export function watchClient(chainId: number): WatchClient {
  const client = publicClient(chainId);
  return {
    code: (address) => client.getCode({ address }),
    call: async (to, data, gas) => (await client.call({ to, data, gas })).data,
    activeWatches: (executor, owner) => client.readContract({ address: executor, abi: WATCH_READ_ABI, functionName: "activeWatchesByOwner", args: [owner] }),
  };
}

export function logSource(chainId: number): LogSource {
  const client = publicClient(chainId);
  return {
    getLogs: (query) =>
      client.request({
        method: "eth_getLogs",
        params: [
          {
            address: [...query.address] as Address[],
            topics: query.topics.map((topic) => (topic === null || typeof topic === "string" ? topic : [...topic])),
            fromBlock: `0x${query.fromBlock.toString(16)}`,
            toBlock: `0x${query.toBlock.toString(16)}`,
          },
        ],
      }).then((logs) => logs.map((log) => formatLog(log))),
  };
}
