import { getAddress, isAddress, type Address, type EIP1193Provider } from "viem";
import type { WalletResult } from "./wallet.ts";

export const SESSION_ENDED_MESSAGE = "This wallet session ended (disconnected or account changed)";
const UNAUTHORIZED = 4100;

export type DisconnectOutcome = "revoked" | "forgotten";

export function parseChainId(value: unknown): number | null {
  if (typeof value === "number") return Number.isSafeInteger(value) && value > 0 ? value : null;
  if (typeof value !== "string") return null;
  const parsed = value.startsWith("0x") ? Number.parseInt(value.slice(2), 16) : Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function readChainId(provider: EIP1193Provider): Promise<number | null> {
  try {
    return parseChainId(await provider.request({ method: "eth_chainId" }));
  } catch {
    return null;
  }
}

export async function silentAccount(provider: EIP1193Provider): Promise<WalletResult<Address>> {
  try {
    const first = (await provider.request({ method: "eth_accounts" }))[0];
    return first === undefined || !isAddress(first) ? { ok: false, message: "" } : { ok: true, value: getAddress(first) };
  } catch {
    return { ok: false, message: "" };
  }
}

export async function revokeAccess(provider: EIP1193Provider): Promise<DisconnectOutcome> {
  try {
    await provider.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] });
    return "revoked";
  } catch {
    return "forgotten";
  }
}

export function guardProvider(raw: EIP1193Provider, alive: (provider: EIP1193Provider) => boolean): EIP1193Provider {
  const ended = () => Promise.reject(Object.assign(new Error(SESSION_ENDED_MESSAGE), { code: UNAUTHORIZED }));
  const guarded: EIP1193Provider = new Proxy(raw, {
    get(target, key): unknown {
      const value: unknown = Reflect.get(target, key);
      if (typeof value !== "function") return value;
      if (key !== "request") return value.bind(target);
      return (...args: unknown[]): unknown => (alive(guarded) ? Reflect.apply(value, target, args) : ended());
    },
  });
  return guarded;
}
