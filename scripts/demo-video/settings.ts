import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { getAddress, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { z } from "zod";

export const SITE = "https://alkawari.vercel.app";
export const EVIDENCE = "evidence/demo-video";
export const RECORDER_PATH = join(homedir(), ".config/alkawari/recorder-wallet.json");
export const SISTER = getAddress("0xA1ddEB46A1060C8970E68C3dA34427B1a7B91D4b");
export const PAYER = getAddress("0x34B3A8f0F307DcE5985378864Ad8c266B2cC44A8");
export const NFT = getAddress("0x2CB6B1687C2520B0b7F94604B9BC76D4c1Dacc68");
export const SENTENCES = {
  nft: `Alert me when my DEMO NFT ${NFT} leaves my wallet on Base`,
  approval: "Alert me if I approve anyone to spend 2 USDC or more of my USDC on Base",
  schedule: "Every day, send 1 USDC on Base to my savings",
  money: "When I get USDC on Base, send 1 USDC to my sister on Unichain, max 2 a day",
} as const;

const walletSchema = z.strictObject({
  purpose: z.string(),
  allowedChainIds: z.array(z.number().int()),
  address: z.string(),
  privateKey: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
});

export function recorderAccount() {
  const raw: unknown = JSON.parse(readFileSync(RECORDER_PATH, "utf8"));
  const wallet = walletSchema.parse(raw);
  const account = privateKeyToAccount(wallet.privateKey as Hex);
  if (account.address !== getAddress(wallet.address)) throw new Error("Recorder address does not match its key");
  return account;
}

export function contacts() {
  return [{ label: "sister", address: SISTER }, { label: "savings", address: recorderAccount().address }];
}
