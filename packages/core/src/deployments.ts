import { getAddress, type Address } from "viem";
import { z } from "zod";

export const RULE_ABIS = ["v2", "v3"] as const;
export type RuleAbi = (typeof RULE_ABIS)[number];

export const LASNA_CHAIN_KEY = "5318007";
const ACTION_CHAIN_KEYS = ["84532", "1301"] as const;

const addressString = z.string().refine((value) => /^0x[0-9a-fA-F]{40}$/.test(value), "not an address");

export interface DeploymentChain {
  readonly chainId: number;
  readonly executor: Address;
  readonly engine: Address;
  readonly callbackProxy: Address;
  readonly deployBlock: bigint;
}

export interface DeploymentEntry {
  readonly deployment: number;
  readonly abi: RuleAbi;
  readonly current: boolean;
  readonly label: string;
  readonly lasnaEngine: Address | null;
  readonly lasnaDeployBlock: bigint | null;
  readonly chains: readonly DeploymentChain[];
}

const retiredChain = z.object({
  engine: addressString.optional(),
  executor: addressString.nullable().optional(),
  callbackProxy: addressString.optional(),
  deployBlock: z.number().int().positive().optional(),
}).loose();

const retiredEntry = z.object({
  label: z.string().min(1),
  deployment: z.number().int().positive(),
  abi: z.enum(RULE_ABIS),
}).loose();

const deploymentHeader = z.object({
  deployment: z.number().int().positive(),
  abi: z.enum(RULE_ABIS),
  retired: z.array(z.unknown()),
}).loose();

type RetiredChain = z.infer<typeof retiredChain>;

function chainOf(chainId: number, entry: RetiredChain | undefined, lasnaEngine: Address | null): DeploymentChain | null {
  if (entry === undefined || entry.executor === undefined || entry.executor === null) return null;
  if (entry.callbackProxy === undefined || entry.deployBlock === undefined) return null;
  const engine = entry.engine === undefined ? lasnaEngine : getAddress(entry.engine);
  if (engine === null) return null;
  return {
    chainId,
    executor: getAddress(entry.executor),
    engine,
    callbackProxy: getAddress(entry.callbackProxy),
    deployBlock: BigInt(entry.deployBlock),
  };
}

function entryOf(raw: Record<string, unknown>, meta: { deployment: number; abi: RuleAbi; label: string; current: boolean }): DeploymentEntry {
  const lasna = retiredChain.safeParse(raw[LASNA_CHAIN_KEY]);
  const lasnaEngine = lasna.success && lasna.data.engine !== undefined ? getAddress(lasna.data.engine) : null;
  const lasnaDeployBlock = lasna.success && lasna.data.deployBlock !== undefined ? BigInt(lasna.data.deployBlock) : null;
  const chains = ACTION_CHAIN_KEYS.flatMap((key) => {
    const parsed = retiredChain.safeParse(raw[key]);
    const chain = chainOf(Number(key), parsed.success ? parsed.data : undefined, lasnaEngine);
    return chain === null ? [] : [chain];
  });
  return { ...meta, lasnaEngine, lasnaDeployBlock, chains };
}

export function parseDeployments(raw: unknown): readonly DeploymentEntry[] {
  const header = deploymentHeader.parse(raw);
  const file = raw as Record<string, unknown>;
  const current = entryOf(file, { deployment: header.deployment, abi: header.abi, label: "current deployment", current: true });
  const retired = header.retired.map((item) => {
    const parsed = retiredEntry.parse(item);
    return entryOf(item as Record<string, unknown>, { deployment: parsed.deployment, abi: parsed.abi, label: parsed.label, current: false });
  });
  return [current, ...retired];
}

export function deploymentById(deployments: readonly DeploymentEntry[], id: number): DeploymentEntry | undefined {
  return deployments.find((entry) => entry.deployment === id);
}

export function deploymentChain(entry: DeploymentEntry, chainId: number): DeploymentChain | undefined {
  return entry.chains.find((chain) => chain.chainId === chainId);
}
