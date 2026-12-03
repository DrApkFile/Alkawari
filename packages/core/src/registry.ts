import { getAddress, type Address } from "viem";
import { z } from "zod";
import addressesJson from "../../../contracts/addresses.json" with { type: "json" };
import { parseDeployments, type DeploymentEntry, type RuleAbi } from "./deployments.ts";

export type NetworkName = "base" | "unichain";
export type Environment = "testnet" | "mainnet";

export interface TokenEntry {
  readonly symbol: string;
  readonly address: Address;
  readonly decimals: number;
}

export interface TriggerPairing {
  readonly triggerChainId: number;
  readonly triggerToken: Address;
  readonly actionToken: Address;
}

export interface ChainEntry {
  readonly chainId: number;
  readonly network: NetworkName;
  readonly name: string;
  readonly executor: Address;
  readonly engine: Address;
  readonly callbackProxy: Address;
  readonly tokens: readonly TokenEntry[];
  readonly triggerPairings: readonly TriggerPairing[];
}

export interface Registry {
  readonly environment: Environment;
  readonly deployment: number;
  readonly abi: RuleAbi;
  readonly chains: readonly ChainEntry[];
  readonly deployments: readonly DeploymentEntry[];
}

export const USDC_SYMBOL = "USDC";
export const USDC_DECIMALS = 6;
export const BASE_SEPOLIA_CHAIN_ID = 84532;
export const UNICHAIN_SEPOLIA_CHAIN_ID = 1301;

const addressString = z.string().refine((value) => /^0x[0-9a-fA-F]{40}$/.test(value), "not an address");

const deployedChain = z.object({
  name: z.string().min(1),
  engine: addressString,
  executor: addressString,
  usdc: addressString,
  callbackProxy: addressString,
  deployBlock: z.number().int().positive(),
  demoNft: addressString.optional(),
}).strict();

const addressesFile = z.object({
  "84532": deployedChain,
  "1301": deployedChain,
});

const CROSS_CHAIN_TRIGGERS: readonly { readonly actionChainId: number; readonly triggerChainId: number }[] = [
  { actionChainId: UNICHAIN_SEPOLIA_CHAIN_ID, triggerChainId: BASE_SEPOLIA_CHAIN_ID },
];

type DeployedChain = z.infer<typeof deployedChain>;

function chainEntry(chainId: number, network: NetworkName, deployed: DeployedChain): Omit<ChainEntry, "triggerPairings"> {
  return {
    chainId,
    network,
    name: deployed.name,
    executor: getAddress(deployed.executor),
    engine: getAddress(deployed.engine),
    callbackProxy: getAddress(deployed.callbackProxy),
    tokens: [{ symbol: USDC_SYMBOL, address: getAddress(deployed.usdc), decimals: USDC_DECIMALS }],
  };
}

function usdcOf(chain: Omit<ChainEntry, "triggerPairings">): Address {
  const usdc = chain.tokens.find((token) => token.symbol === USDC_SYMBOL);
  if (usdc === undefined) throw new Error(`registry: no USDC on chain ${chain.chainId}`);
  return usdc.address;
}

export function buildTestnetRegistry(raw: unknown): Registry {
  const parsed = addressesFile.parse(raw);
  const bare = [
    chainEntry(BASE_SEPOLIA_CHAIN_ID, "base", parsed["84532"]),
    chainEntry(UNICHAIN_SEPOLIA_CHAIN_ID, "unichain", parsed["1301"]),
  ];
  const chains = bare.map((chain): ChainEntry => {
    const own: TriggerPairing = { triggerChainId: chain.chainId, triggerToken: usdcOf(chain), actionToken: usdcOf(chain) };
    const cross = CROSS_CHAIN_TRIGGERS.filter((pair) => pair.actionChainId === chain.chainId).map((pair) => {
      const triggerChain = bare.find((candidate) => candidate.chainId === pair.triggerChainId);
      if (triggerChain === undefined) throw new Error(`registry: no trigger chain ${pair.triggerChainId}`);
      return { triggerChainId: pair.triggerChainId, triggerToken: usdcOf(triggerChain), actionToken: usdcOf(chain) };
    });
    return { ...chain, triggerPairings: [own, ...cross] };
  });
  const deployments = parseDeployments(raw);
  const current = deployments[0];
  if (current === undefined) throw new Error("registry: no current deployment");
  return { environment: "testnet", deployment: current.deployment, abi: current.abi, chains, deployments };
}

export const TESTNET_REGISTRY: Registry = buildTestnetRegistry(addressesJson);

export function chainByNetwork(registry: Registry, network: string): ChainEntry | undefined {
  return registry.chains.find((chain) => chain.network === network);
}

export function chainById(registry: Registry, chainId: number): ChainEntry | undefined {
  return registry.chains.find((chain) => chain.chainId === chainId);
}

export function tokenBySymbol(chain: ChainEntry, symbol: string): TokenEntry | undefined {
  return chain.tokens.find((token) => token.symbol === symbol);
}

export function protectedAddresses(registry: Registry): ReadonlySet<string> {
  const all = registry.chains.flatMap((chain) => [
    chain.executor,
    chain.engine,
    chain.callbackProxy,
    ...chain.tokens.map((token) => token.address),
  ]);
  return new Set(all.map((address) => address.toLowerCase()));
}
