import { readFileSync } from "node:fs";
import { z } from "zod";
import { OUT } from "./context.ts";

export const uint = z.string().regex(/^(0|[1-9]\d*)$/).transform(BigInt);
export const hex = z.string().regex(/^0x[0-9a-fA-F]{64}$/).transform((value) => value as `0x${string}`);
const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/).transform((value) => value as `0x${string}`);
const credit = z.strictObject({ chainId: z.number().int(), beneficiary: address, provider: address.nullable(), balance: uint.nullable(), reserves: uint.nullable(), debt: uint.nullable() });
const terms = z.strictObject({ triggerKind: z.number().int(), triggerChainId: uint, triggerToken: address, minAmount: uint, everySeconds: uint, perRun: uint, perDay: uint, expiresAt: uint, walletPerDay: uint, protectedBalance: uint, expectedPolicyVersion: uint, summaryHash: hex });
const plan = z.strictObject({ owner: address, terms, createdAt: uint, dayIndex: uint, spentInDay: uint, totalPaid: uint, runs: uint, subscriptionKey: hex, paused: z.boolean(), cancelled: z.boolean(), completed: z.boolean() });
const item = z.strictObject({ label: z.string(), recipient: address, target: uint, intervalSeconds: uint, periodIndex: uint, paidInPeriod: uint, totalPaid: uint });
export const snapshotSchema = z.strictObject({ classification: z.string(), at: z.string(), label: z.string(), chains: z.array(z.strictObject({ chainId: z.number().int(), blockNumber: uint, timestamp: uint, wallets: z.array(z.strictObject({ role: z.string(), address, usdc: uint, native: uint })), policy: z.strictObject({ perDay: uint, protectedBalance: uint, spentInDay: uint, dayIndex: uint, version: uint, paused: z.boolean() }), allowance: uint, plans: z.array(z.strictObject({ stage: z.string(), id: uint, plan, items: z.array(item) })), credit })), engineCredit: credit });
export function checkpoint(label: string) { return snapshotSchema.parse(JSON.parse(readFileSync(`${OUT}/snapshot-${label}.json`, "utf8"))); }
export function chainAt(label: string, chainId = 1301) {
  const found = checkpoint(label).chains.find((chain) => chain.chainId === chainId);
  if (found === undefined) throw new Error(`Missing recorded ${chainId} chain checkpoint`);
  return found;
}
export function planAt(label: string, stage: string) {
  const found = chainAt(label, stage === "base" ? 84532 : 1301).plans.find((plan) => plan.stage === stage);
  if (found === undefined) throw new Error(`Missing recorded ${stage} plan checkpoint`);
  return found;
}
