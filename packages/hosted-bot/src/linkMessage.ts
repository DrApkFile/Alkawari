import { getAddress, type Address } from "viem";
import { BOT_LIMITS } from "./limits.ts";

const CODE_ALPHABET = /^[A-Za-z0-9_-]{16,64}$/;

export function isLinkCode(value: string): boolean {
  return CODE_ALPHABET.test(value);
}

export function newLinkCode(random: (bytes: Uint8Array<ArrayBuffer>) => void): string {
  const bytes = new Uint8Array(BOT_LIMITS.LINK_CODE_BYTES);
  random(bytes);
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function linkMessage(wallet: Address, code: string, expiresAt: number): string {
  return [
    "Alkawari: send my rule alerts to Telegram.",
    `Wallet: ${getAddress(wallet)}`,
    `Code: ${code}`,
    `Expires: ${new Date(expiresAt * 1_000).toISOString()} (${BOT_LIMITS.LINK_CODE_TTL_SECONDS / 60} minutes after it was issued)`,
    "Signing this is free. It is not a transaction and moves no funds.",
  ].join("\n");
}

export function shortWallet(wallet: string): string {
  const address = getAddress(wallet);
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}
