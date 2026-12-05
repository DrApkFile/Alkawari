import { getAddress, type Address } from "viem";
import { TESTNET_REGISTRY } from "@alkawari/core";
import { z } from "zod";
import source from "../../../../contracts/goals-addresses.json" with { type: "json" };

const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/).transform((value) => getAddress(value));
const block = z.string().regex(/^[1-9]\d*$/);
const engineSchema = z.strictObject({ address, deployBlock: block, transactionHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/) });
const chainSchema = z.strictObject({ chainId: z.union([z.literal(84532), z.literal(1301)]), executor: address, deployBlock: block, transactionHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/) });
export const goalsManifestSchema = z.strictObject({ environment: z.literal("testnet"), engine: engineSchema.nullable(), chains: z.array(chainSchema).max(2) }).superRefine((value, ctx) => {
  if (value.chains.length > 0 && value.engine === null) ctx.addIssue({ code: "custom", message: "Goals executors need a recorded engine" });
  if (new Set(value.chains.map((chain) => chain.chainId)).size !== value.chains.length) ctx.addIssue({ code: "custom", message: "Goals chain IDs must be unique" });
});
const manifest = goalsManifestSchema.parse(source);
export interface GoalsDeployment {
  readonly chainId: number;
  readonly name: string;
  readonly executor: Address;
  readonly engine: Address;
  readonly token: Address;
  readonly callbackProxy: Address;
  readonly deployBlock: bigint;
  readonly engineDeployBlock: bigint;
}
export function goalsDeployment(chainId: number): GoalsDeployment | null {
  const entry = manifest.chains.find((chain) => chain.chainId === chainId);
  const network = TESTNET_REGISTRY.chains.find((chain) => chain.chainId === chainId);
  const token = network?.tokens.find((item) => item.symbol === "USDC");
  if (entry === undefined || manifest.engine === null) return null;
  if (network === undefined || token === undefined) throw new Error("Goals deployment has no pinned action token");
  return { chainId, name: network.name, executor: entry.executor, engine: manifest.engine.address, token: token.address, callbackProxy: network.callbackProxy, deployBlock: BigInt(entry.deployBlock), engineDeployBlock: BigInt(manifest.engine.deployBlock) };
}
export function goalProtectedAddresses(): readonly Address[] {
  return [...manifest.chains.map((chain) => chain.executor), ...(manifest.engine === null ? [] : [manifest.engine.address])];
}
