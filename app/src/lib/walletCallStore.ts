import { getAddress, type Address, type Hex } from "viem";
import { z } from "zod";
import type { KeyValueStore } from "./addressBook.ts";
import type { TxRequest } from "./wallet.ts";

export const WALLET_CALLS_KEY = "alkawari.walletCalls.v1";
export const WALLET_CALLS_CHANGED = "alkawari:wallet-calls-changed";
const MAX_PENDING_CALLS = 64;
const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/).transform((value) => getAddress(value));
const data = z.string().regex(/^0x(?:[0-9a-fA-F]{2})*$/).transform((value) => value as Hex);
const schema = z.strictObject({ scope: z.string().min(1).max(256), label: z.string().min(1).max(200), hash: z.string().regex(/^0x[0-9a-fA-F]{64}$/).transform((value) => value as Hex), account: address, chainId: z.number().int().positive(), to: address, data, value: z.string().regex(/^(0|[1-9]\d*)$/) });
const list = z.array(schema).max(MAX_PENDING_CALLS);
export type PendingWalletCall = z.infer<typeof schema>;
export type WalletCallRead = { readonly ok: true; readonly calls: readonly PendingWalletCall[] } | { readonly ok: false };

export function readWalletCalls(store: KeyValueStore | null): WalletCallRead {
  if (store === null) return { ok: false };
  try {
    const raw = store.getItem(WALLET_CALLS_KEY);
    const parsed = list.safeParse(raw === null ? [] : JSON.parse(raw));
    return parsed.success ? { ok: true, calls: parsed.data } : { ok: false };
  } catch {
    return { ok: false };
  }
}

export function saveWalletCall(store: KeyValueStore | null, scope: string, call: PendingWalletCall | null): boolean {
  const read = readWalletCalls(store);
  if (store === null || !read.ok) return false;
  const others = read.calls.filter((entry) => entry.scope !== scope);
  const next = call === null ? others : [call, ...others];
  if (next.length > MAX_PENDING_CALLS || !list.safeParse(next).success) return false;
  try {
    store.setItem(WALLET_CALLS_KEY, JSON.stringify(next));
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") window.dispatchEvent(new Event(WALLET_CALLS_CHANGED));
    return true;
  } catch { return false; }
}

export function pendingWalletCall(scope: string, label: string, account: Address, hash: Hex, tx: TxRequest): PendingWalletCall {
  return schema.parse({ scope, label, account, hash, ...tx, value: (tx.value ?? 0n).toString() });
}
