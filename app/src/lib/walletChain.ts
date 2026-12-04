import type { Address } from "viem";
import { ACTION_CHAIN_IDS, chainInfo } from "./chains.ts";

export type ChainBadge =
  | { readonly kind: "supported"; readonly chainId: number; readonly name: string; readonly short: string }
  | { readonly kind: "wrong"; readonly chainId: number }
  | { readonly kind: "unknown" };

const SHORT_NAMES: Readonly<Record<string, string>> = { "Base Sepolia": "Base", "Unichain Sepolia": "Unichain" };

export function chainBadge(chainId: number | null): ChainBadge {
  if (chainId === null) return { kind: "unknown" };
  const found = ACTION_CHAIN_IDS.includes(chainId) ? chainInfo(chainId) : null;
  if (found === null) return { kind: "wrong", chainId };
  return { kind: "supported", chainId, name: found.name, short: SHORT_NAMES[found.name] ?? found.name };
}

export function walletChains(): readonly { readonly chainId: number; readonly name: string }[] {
  return ACTION_CHAIN_IDS.flatMap((chainId) => {
    const found = chainInfo(chainId);
    return found === null ? [] : [{ chainId, name: found.name }];
  });
}

export function addressUrl(chainId: number | null, account: Address): string | null {
  const badge = chainBadge(chainId);
  const shown = badge.kind === "supported" ? badge.chainId : ACTION_CHAIN_IDS[0];
  const found = shown === undefined ? null : chainInfo(shown);
  return found === null ? null : `${found.explorer}/address/${account}`;
}

export function shortAddress(account: Address): string {
  return `${account.slice(0, 6)}…${account.slice(-4)}`;
}
