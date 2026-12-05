import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { getAddress, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { z } from "zod";
import { publicClient } from "../../../app/src/lib/clients.ts";
import { chainInfo } from "../../../app/src/lib/chains.ts";
import { goalsDeployment } from "../../../app/src/lib/goals/deployments.ts";

export const OUT = "evidence/goals/live-proof";
export const SITE = "https://alkawari.vercel.app";
export const STORAGE = join(homedir(), ".config/alkawari/goals-proof-browser.json");
const hex = z.string().regex(/^0x[0-9a-fA-F]{64}$/).transform((value) => value as Hex);
const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/).transform((value) => getAddress(value));
const secret = z.strictObject({ address, privateKey: hex });
const walletSchema = z.strictObject({ purpose: z.string(), allowedChainIds: z.tuple([z.literal(84532), z.literal(1301)]), createdAt: z.string(), wallets: z.strictObject({ owner: secret, funder: secret, bill: secret, savings: secret }) });
const path = join(homedir(), ".config/alkawari/goals-proof-wallet.json");
const publicWallets = z.strictObject({ classification: z.string(), createdAt: z.string(), addresses: z.strictObject({ owner: address, funder: address, bill: address, savings: address }) });
export const addresses = publicWallets.parse(JSON.parse(readFileSync(`${OUT}/wallets.json`, "utf8"))).addresses;
export function account(role: "owner" | "funder") {
  if ((statSync(path).mode & 0o777) !== 0o600) throw new Error("Proof keys require permissions 600");
  const privateWallets = walletSchema.parse(JSON.parse(readFileSync(path, "utf8"))).wallets;
  const entry = privateWallets[role];
  const signer = privateKeyToAccount(entry.privateKey);
  if (signer.address !== entry.address || signer.address !== addresses[role]) throw new Error("Proof key/address mismatch");
  return signer;
}
export function network(chainId: number) {
  if (chainId !== 84532 && chainId !== 1301) throw new Error("Proof signing supports the two pinned testnets only");
  const chain = chainInfo(chainId);
  const target = goalsDeployment(chainId);
  if (chain === null || target === null) throw new Error("Missing pinned goals deployment");
  return { ...chain, target, client: publicClient(chainId) };
}
export function write(name: string, value: unknown) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/${name}.json`, JSON.stringify(value, (_key, entry: unknown) => typeof entry === "bigint" ? entry.toString() : entry, 2) + "\n");
}
export function append(name: string, value: unknown) {
  mkdirSync(OUT, { recursive: true });
  appendFileSync(`${OUT}/${name}.jsonl`, JSON.stringify(value, (_key, entry: unknown) => typeof entry === "bigint" ? entry.toString() : entry) + "\n");
}
export const submittedSchema = z.strictObject({ label: z.string(), chainId: z.number().int(), from: address, to: address, data: z.string().transform((value) => value as Hex), hash: hex, nonce: z.number().int(), gas: z.string(), maxFeePerGas: z.string(), balanceBefore: z.string(), at: z.string() });
export function submitted() {
  const file = `${OUT}/transactions.jsonl`;
  return existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map((row) => submittedSchema.parse(JSON.parse(row))) : [];
}
const eventSchema = z.strictObject({ chainId: z.number().int(), address: z.string(), eventName: z.string(), args: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])), blockNumber: z.string(), logIndex: z.number().int(), hash: hex });
export function events() {
  const file = `${OUT}/events.jsonl`;
  return existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map((line) => eventSchema.parse(JSON.parse(line))) : [];
}
export const planSchema = z.strictObject({ chainId: z.number().int(), id: z.string().regex(/^\d+$/), hash: hex, summaryHash: hex });
const stateSchema = z.strictObject({ plans: z.record(z.string(), planSchema) });
export function state() {
  return existsSync(`${OUT}/state.json`) ? stateSchema.parse(JSON.parse(readFileSync(`${OUT}/state.json`, "utf8"))) : { plans: {} as Record<string, z.infer<typeof planSchema>> };
}
