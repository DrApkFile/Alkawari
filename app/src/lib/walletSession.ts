import { getAddress, isAddress, type Address, type EIP1193Provider } from "viem";
import type { WalletChoice } from "./eip6963.ts";
import { connectWallet } from "./wallet.ts";
import { guardProvider, parseChainId, readChainId, revokeAccess, silentAccount, type DisconnectOutcome } from "./walletRequests.ts";

export { SESSION_ENDED_MESSAGE, type DisconnectOutcome } from "./walletRequests.ts";

export const REMEMBERED_WALLET_KEY = "alkawari.wallet.v1";
export const WALLET_LEFT_MESSAGE = "Your wallet disconnected this site. Nothing was sent.";

export interface WalletStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type Session =
  | { readonly status: "disconnected" }
  | { readonly status: "connecting"; readonly wallet: WalletChoice }
  | { readonly status: "connected"; readonly wallet: WalletChoice; readonly account: Address; readonly chainId: number | null; readonly provider: EIP1193Provider };

export interface SessionState {
  readonly session: Session;
  readonly message: string | null;
}

export interface WalletSession {
  readonly state: () => SessionState;
  readonly subscribe: (listener: () => void) => () => void;
  readonly connect: (choice: WalletChoice) => Promise<void>;
  readonly restore: (choice: WalletChoice) => Promise<void>;
  readonly disconnect: () => Promise<DisconnectOutcome>;
  readonly notify: (message: string | null) => void;
}

const DISCONNECTED: Session = { status: "disconnected" };
const NOOP = () => undefined;

export function walletKey(choice: WalletChoice): string {
  return choice.rdns === "" ? choice.name : choice.rdns;
}

function guarded(action: () => void): void {
  try {
    action();
  } catch {
    return;
  }
}

function remembered(store: WalletStore | null): string | null {
  try {
    return store?.getItem(REMEMBERED_WALLET_KEY) ?? null;
  } catch {
    return null;
  }
}

export function createWalletSession(store: WalletStore | null): WalletSession {
  let current: SessionState = { session: DISCONNECTED, message: null };
  let generation = 0;
  let detach: () => void = NOOP;
  const listeners = new Set<() => void>();

  const set = (next: SessionState) => {
    current = next;
    for (const listener of listeners) listener();
  };

  const connected = (token: number, change: (session: Extract<Session, { status: "connected" }>) => Session) => {
    if (token !== generation || current.session.status !== "connected") return;
    set({ ...current, session: change(current.session) });
  };

  const alive = (provider: EIP1193Provider) => current.session.status === "connected" && current.session.provider === provider;
  const forAccount = (wallet: WalletChoice) => guardProvider(wallet.provider, alive);

  const clear = (message: string | null) => {
    generation += 1;
    detach();
    detach = NOOP;
    guarded(() => { store?.removeItem(REMEMBERED_WALLET_KEY); });
    set({ session: DISCONNECTED, message });
  };

  const attach = (wallet: WalletChoice, token: number) => {
    const onAccounts = (accounts: readonly string[]) => {
      const first = accounts[0];
      if (token !== generation) return;
      if (first === undefined || !isAddress(first)) clear(WALLET_LEFT_MESSAGE);
      else connected(token, (session) => (session.account === getAddress(first) ? session : { ...session, account: getAddress(first), provider: forAccount(wallet) }));
    };
    const onChain = (chainId: string) => { connected(token, (session) => ({ ...session, chainId: parseChainId(chainId) })); };
    wallet.provider.on("accountsChanged", onAccounts);
    wallet.provider.on("chainChanged", onChain);
    detach = () => {
      wallet.provider.removeListener("accountsChanged", onAccounts);
      wallet.provider.removeListener("chainChanged", onChain);
    };
  };

  const open = async (wallet: WalletChoice, prompt: boolean) => {
    detach();
    detach = NOOP;
    generation += 1;
    const token = generation;
    set({ session: { status: "connecting", wallet }, message: null });
    const result = prompt ? await connectWallet(wallet.provider) : await silentAccount(wallet.provider);
    if (token !== generation) return;
    if (!result.ok) {
      if (prompt) set({ session: DISCONNECTED, message: result.message });
      else clear(null);
      return;
    }
    guarded(() => { store?.setItem(REMEMBERED_WALLET_KEY, walletKey(wallet)); });
    attach(wallet, token);
    set({ session: { status: "connected", wallet, account: result.value, chainId: null, provider: forAccount(wallet) }, message: null });
    const chainId = await readChainId(wallet.provider);
    connected(token, (session) => (session.chainId === null ? { ...session, chainId } : session));
  };

  return {
    state: () => current,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    connect: (choice) => open(choice, true),
    restore: async (choice) => {
      if (current.session.status !== "disconnected" || remembered(store) !== walletKey(choice)) return;
      await open(choice, false);
    },
    disconnect: async () => {
      const session = current.session;
      clear(null);
      return session.status === "connected" ? revokeAccess(session.wallet.provider) : "forgotten";
    },
    notify: (message) => { set({ ...current, message }); },
  };
}
