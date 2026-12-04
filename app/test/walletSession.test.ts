import { describe, expect, it } from "vitest";
import type { EIP1193Provider } from "viem";
import type { WalletChoice } from "../src/lib/eip6963.ts";
import { createWalletSession, REMEMBERED_WALLET_KEY, SESSION_ENDED_MESSAGE, WALLET_LEFT_MESSAGE, type WalletStore } from "../src/lib/walletSession.ts";
import { addressUrl, chainBadge, shortAddress } from "../src/lib/walletChain.ts";

const FIRST = "0x2B40C3271B664f096D888569577dA82bFF6Cf234";
const SECOND = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
const BASE_SEPOLIA = "0x14a34";

type Handler = (value: unknown) => void;

function fakeWallet(options: { accounts?: string[]; chainId?: string; revoke?: "ok" | "unsupported" } = {}) {
  const handlers = new Map<string, Set<Handler>>();
  const calls: string[] = [];
  let accounts = options.accounts ?? [FIRST];
  const request = ({ method }: { method: string }): Promise<unknown> => {
    calls.push(method);
    if (method === "eth_requestAccounts" || method === "eth_accounts") return Promise.resolve(accounts);
    if (method === "eth_chainId") return Promise.resolve(options.chainId ?? BASE_SEPOLIA);
    if (method === "wallet_revokePermissions" && options.revoke === "ok") {
      accounts = [];
      return Promise.resolve(null);
    }
    return Promise.reject(Object.assign(new Error("Method not supported"), { code: 4200 }));
  };
  const provider = {
    request,
    on: (event: string, handler: Handler) => { handlers.set(event, (handlers.get(event) ?? new Set()).add(handler)); },
    removeListener: (event: string, handler: Handler) => { handlers.get(event)?.delete(handler); },
  } as unknown as EIP1193Provider;
  const emit = (event: string, value: unknown) => { for (const handler of handlers.get(event) ?? []) handler(value); };
  const listening = () => [...handlers.values()].reduce((total, set) => total + set.size, 0);
  const choice: WalletChoice = { id: "uuid-1", name: "Rabby", rdns: "io.rabby", icon: null, provider, fallback: false };
  return { choice, calls, emit, listening };
}

function memoryStore(): WalletStore & { readonly data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, value); }, removeItem: (key) => { data.delete(key); } };
}

describe("wallet session", () => {
  it("connect: asks the chosen wallet for an account, reads its chain, and remembers which wallet it was", async () => {
    const wallet = fakeWallet();
    const store = memoryStore();
    const session = createWalletSession(store);
    await session.connect(wallet.choice);
    expect(session.state().session).toMatchObject({ status: "connected", account: FIRST, chainId: 84532 });
    expect(wallet.calls).toEqual(["eth_requestAccounts", "eth_chainId"]);
    expect(store.data.get(REMEMBERED_WALLET_KEY)).toBe("io.rabby");
  });

  it("disconnect: clears the session, the remembered wallet and every listener, and a later restore does not reconnect", async () => {
    const wallet = fakeWallet({ revoke: "ok" });
    const store = memoryStore();
    const session = createWalletSession(store);
    await session.connect(wallet.choice);
    expect(await session.disconnect()).toBe("revoked");
    expect(session.state()).toEqual({ session: { status: "disconnected" }, message: null });
    expect(store.data.has(REMEMBERED_WALLET_KEY)).toBe(false);
    expect(wallet.listening()).toBe(0);
    wallet.emit("accountsChanged", [SECOND]);
    await session.restore(wallet.choice);
    expect(session.state().session.status).toBe("disconnected");
    expect(wallet.calls.filter((method) => method === "eth_accounts")).toEqual([]);
  });

  it("disconnect during a pending connect: the late answer is ignored and nothing acts for that address", async () => {
    const wallet = fakeWallet();
    const session = createWalletSession(memoryStore());
    const pending = session.connect(wallet.choice);
    await session.disconnect();
    await pending;
    expect(session.state().session.status).toBe("disconnected");
    expect(wallet.listening()).toBe(0);
  });

  it("a provider a page captured before disconnecting or switching account refuses to act for the old address", async () => {
    const wallet = fakeWallet();
    const session = createWalletSession(memoryStore());
    const providerOf = () => { const now = session.state().session; if (now.status !== "connected") throw new Error("not connected"); return now.provider; };
    await session.connect(wallet.choice);
    const first = providerOf();
    await expect(first.request({ method: "eth_accounts" })).resolves.toEqual([FIRST]);
    wallet.emit("accountsChanged", [SECOND]);
    const second = providerOf();
    await expect(first.request({ method: "eth_accounts" })).rejects.toMatchObject({ code: 4100, message: SESSION_ENDED_MESSAGE });
    await expect(second.request({ method: "eth_chainId" })).resolves.toBe(BASE_SEPOLIA);
    await session.disconnect();
    await expect(second.request({ method: "eth_chainId" })).rejects.toMatchObject({ code: 4100 });
    expect(wallet.calls.filter((method) => method === "eth_sendTransaction")).toEqual([]);
  });

  it("revoke fallback: a wallet without wallet_revokePermissions is forgotten locally, silently", async () => {
    const wallet = fakeWallet({ revoke: "unsupported" });
    const store = memoryStore();
    const session = createWalletSession(store);
    await session.connect(wallet.choice);
    expect(await session.disconnect()).toBe("forgotten");
    expect(wallet.calls).toContain("wallet_revokePermissions");
    expect(session.state()).toEqual({ session: { status: "disconnected" }, message: null });
    expect(store.data.has(REMEMBERED_WALLET_KEY)).toBe(false);
  });

  it("switching account mid-session follows the wallet live; an empty account list disconnects", async () => {
    const wallet = fakeWallet();
    const store = memoryStore();
    const session = createWalletSession(store);
    await session.connect(wallet.choice);
    wallet.emit("accountsChanged", [SECOND.toLowerCase()]);
    expect(session.state().session).toMatchObject({ status: "connected", account: SECOND });
    wallet.emit("accountsChanged", []);
    expect(session.state()).toEqual({ session: { status: "disconnected" }, message: WALLET_LEFT_MESSAGE });
    expect(store.data.has(REMEMBERED_WALLET_KEY)).toBe(false);
  });

  it("an unsupported chain shows as the wrong network, live, and switching back clears it", async () => {
    const wallet = fakeWallet({ chainId: "0x1" });
    const session = createWalletSession(memoryStore());
    await session.connect(wallet.choice);
    const chainOf = () => { const now = session.state().session; return now.status === "connected" ? now.chainId : null; };
    expect(chainBadge(chainOf())).toEqual({ kind: "wrong", chainId: 1 });
    wallet.emit("chainChanged", "0x515");
    expect(chainBadge(chainOf())).toMatchObject({ kind: "supported", name: "Unichain Sepolia", short: "Unichain" });
    expect(chainBadge(null)).toEqual({ kind: "unknown" });
  });

  it("restore: reconnects the remembered wallet without a prompt, and forgets it if the wallet no longer shares an account", async () => {
    const store = memoryStore();
    store.setItem(REMEMBERED_WALLET_KEY, "io.rabby");
    const wallet = fakeWallet();
    const session = createWalletSession(store);
    await session.restore(wallet.choice);
    expect(session.state().session).toMatchObject({ status: "connected", account: FIRST });
    expect(wallet.calls[0]).toBe("eth_accounts");
    const revoked = fakeWallet({ accounts: [] });
    const other = createWalletSession(store);
    await other.restore(revoked.choice);
    expect(other.state()).toEqual({ session: { status: "disconnected" }, message: null });
    expect(store.data.has(REMEMBERED_WALLET_KEY)).toBe(false);
  });

  it("a declined connect says so and leaves nothing connected or remembered", async () => {
    const store = memoryStore();
    const wallet = fakeWallet();
    const declining = { ...wallet.choice, provider: { ...wallet.choice.provider, request: () => Promise.reject(Object.assign(new Error("User rejected"), { code: 4001 })) } as unknown as EIP1193Provider };
    const session = createWalletSession(store);
    await session.connect(declining);
    expect(session.state().session.status).toBe("disconnected");
    expect(session.state().message).toBe("You declined to connect in your wallet. Nothing was sent.");
    expect(store.data.size).toBe(0);
  });

  it("explorer link and short address for the navbar pill", () => {
    expect(addressUrl(1301, FIRST)).toBe(`https://sepolia.uniscan.xyz/address/${FIRST}`);
    expect(addressUrl(1, FIRST)).toBe(`https://sepolia.basescan.org/address/${FIRST}`);
    expect(shortAddress(FIRST)).toBe("0x2B40…f234");
  });
});
