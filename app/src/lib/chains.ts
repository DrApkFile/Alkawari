import { defineChain, type Address, type Chain } from "viem";
import { baseSepolia, unichainSepolia } from "viem/chains";
import { TESTNET_REGISTRY, deploymentById, deploymentChain, type RuleAbi } from "@alkawari/core";

export const LASNA_CHAIN_ID = 5318007;
export const REACTIVE_SYSTEM_ADDRESS: Address = "0x8888888888888888888888888888888888888888";
export const BASE_SEPOLIA_LOG_RANGE = 200n;
export const UNICHAIN_SEPOLIA_LOG_RANGE = 1_000n;
export const LASNA_LOG_RANGE = 10_000n;

export const lasna = defineChain({
  id: LASNA_CHAIN_ID,
  name: "Reactive Lasna",
  nativeCurrency: { name: "lREACT", symbol: "lREACT", decimals: 18 },
  rpcUrls: { default: { http: ["https://lasna-rpc.rnk.dev/"] } },
  blockExplorers: { default: { name: "Reactscan", url: "https://lasna.reactscan.net" } },
  testnet: true,
});

export interface ChainInfo {
  readonly chain: Chain;
  readonly name: string;
  readonly rpcUrl: string;
  readonly explorer: string;
  readonly logRange: bigint;
}

function info(chain: Chain, logRange: bigint): ChainInfo {
  const rpcUrl = chain.rpcUrls.default.http[0];
  const explorer = chain.blockExplorers?.default.url;
  if (rpcUrl === undefined || explorer === undefined) throw new Error(`chain ${chain.id} has no RPC or explorer`);
  return { chain, name: chain.name, rpcUrl, explorer, logRange };
}

export const CHAINS: Readonly<Record<number, ChainInfo>> = {
  [baseSepolia.id]: info(baseSepolia, BASE_SEPOLIA_LOG_RANGE),
  [unichainSepolia.id]: info(unichainSepolia, UNICHAIN_SEPOLIA_LOG_RANGE),
  [LASNA_CHAIN_ID]: info(lasna, LASNA_LOG_RANGE),
};

export const ACTION_CHAIN_IDS: readonly number[] = TESTNET_REGISTRY.chains.map((chain) => chain.chainId);

export function chainInfo(chainId: number): ChainInfo | null {
  return CHAINS[chainId] ?? null;
}

export function txUrl(chainId: number, hash: string): string | null {
  const found = chainInfo(chainId);
  return found === null ? null : `${found.explorer}/tx/${hash}`;
}

export interface Deployment {
  readonly deployment: number;
  readonly abi: RuleAbi;
  readonly current: boolean;
  readonly chainId: number;
  readonly executor: Address;
  readonly callbackProxy: Address;
  readonly engine: Address;
  readonly deployBlock: bigint;
  readonly lasnaDeployBlock: bigint | null;
}

export const CURRENT_DEPLOYMENT = TESTNET_REGISTRY.deployment;
export const LEGACY_DEPLOYMENT = 2;

export function deploymentFor(deploymentId: number, chainId: number): Deployment | null {
  const entry = deploymentById(TESTNET_REGISTRY.deployments, deploymentId);
  const chain = entry === undefined ? undefined : deploymentChain(entry, chainId);
  if (entry === undefined || chain === undefined) return null;
  return { deployment: entry.deployment, abi: entry.abi, current: entry.current, lasnaDeployBlock: entry.lasnaDeployBlock, ...chain };
}

export function currentDeploymentFor(chainId: number): Deployment | null {
  return deploymentFor(CURRENT_DEPLOYMENT, chainId);
}

export function knownDeployments(): readonly number[] {
  return TESTNET_REGISTRY.deployments.filter((entry) => entry.chains.length > 0).map((entry) => entry.deployment);
}
