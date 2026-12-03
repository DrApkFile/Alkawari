import { createPublicClient, formatLog, http, type Address, type Chain, type PublicClient } from "viem";
import { baseSepolia, unichainSepolia } from "viem/chains";
import type { ContractReader } from "./rules.ts";
import type { ChainSource } from "./pass.ts";
import type { ChainView } from "@alkawari/core";

export const BASE_SEPOLIA_LOG_RANGE = 200n;
export const UNICHAIN_SEPOLIA_LOG_RANGE = 1_000n;

const CHAINS: readonly { readonly chain: Chain; readonly logRange: bigint }[] = [
  { chain: baseSepolia, logRange: BASE_SEPOLIA_LOG_RANGE },
  { chain: unichainSepolia, logRange: UNICHAIN_SEPOLIA_LOG_RANGE },
];

export const BASE_SEPOLIA_ID = baseSepolia.id;
export const UNICHAIN_SEPOLIA_ID = unichainSepolia.id;

export function chainViews(): Record<number, ChainView & { readonly logRange: bigint }> {
  return Object.fromEntries(CHAINS.map(({ chain, logRange }) => {
    const explorer = chain.blockExplorers?.default.url;
    if (explorer === undefined) throw new Error(`no explorer for ${chain.name}`);
    return [chain.id, { name: chain.name, explorer, logRange }];
  }));
}

export function liveClients(rpcUrls: Readonly<Record<number, string | undefined>>): ReadonlyMap<number, PublicClient> {
  return new Map(CHAINS.map(({ chain }) => [chain.id, createPublicClient({ chain, transport: http(rpcUrls[chain.id] ?? chain.rpcUrls.default.http[0]) })]));
}

function clientOf(clients: ReadonlyMap<number, PublicClient>, chainId: number): PublicClient {
  const client = clients.get(chainId);
  if (client === undefined) throw new Error(`no RPC client for chain ${chainId}`);
  return client;
}

export function liveSource(clients: ReadonlyMap<number, PublicClient>): ChainSource {
  return {
    latest: (chainId) => clientOf(clients, chainId).getBlockNumber({ cacheTime: 0 }),
    logs: async (chainId, query, fromBlock, toBlock) => {
      const raw = await clientOf(clients, chainId).request({
        method: "eth_getLogs",
        params: [{ address: query.address, topics: [...query.topics], fromBlock: `0x${fromBlock.toString(16)}`, toBlock: `0x${toBlock.toString(16)}` }],
      });
      return raw.map((log) => formatLog(log));
    },
  };
}

export function liveReader(clients: ReadonlyMap<number, PublicClient>): ContractReader {
  return {
    call: async (chainId, to: Address, data) => {
      const result = await clientOf(clients, chainId).call({ to, data });
      if (result.data === undefined) throw new Error(`getRule on ${to} returned no data`);
      return result.data;
    },
  };
}
