"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { addAnnounced, listenForWallets, walletChoices, type WalletChoice } from "../../lib/eip6963.ts";
import { switchToChain } from "../../lib/wallet.ts";
import { createWalletSession, type WalletStore } from "../../lib/walletSession.ts";
import { WalletContext, type WalletState } from "../useWallet.ts";
import { WalletModal } from "./WalletModal.tsx";

function browserWalletStore(): WalletStore | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function WalletProvider({ children }: { readonly children: ReactNode }) {
  const [session] = useState(() => createWalletSession(browserWalletStore()));
  const state = useSyncExternalStore(session.subscribe, session.state, session.state);
  const [announced, setAnnounced] = useState<readonly WalletChoice[]>([]);
  const [injected, setInjected] = useState<unknown>(null);
  const [choosing, setChoosing] = useState(false);

  useEffect(() => {
    setInjected(Reflect.get(window, "ethereum"));
    return listenForWallets(window, (choice) => { setAnnounced((list) => addAnnounced(list, choice)); });
  }, []);

  const choices = useMemo(() => walletChoices(announced, injected), [announced, injected]);

  useEffect(() => {
    for (const choice of choices) void session.restore(choice);
  }, [choices, session]);

  const choose = useCallback((id: string) => {
    const found = choices.find((choice) => choice.id === id);
    setChoosing(false);
    if (found !== undefined) void session.connect(found);
  }, [choices, session]);

  const open = useCallback(() => { setChoosing(true); }, []);
  const cancelChoice = useCallback(() => { setChoosing(false); }, []);
  const dismiss = useCallback(() => { session.notify(null); }, [session]);
  const disconnect = useCallback(() => { void session.disconnect(); }, [session]);
  const { session: now, message } = state;
  const connected = now.status === "connected" ? now : null;

  const switchChain = useCallback((chainId: number) => {
    if (connected === null) return;
    void switchToChain(connected.wallet.provider, chainId).then((result) => { session.notify(result.ok ? null : result.message); });
  }, [connected, session]);

  const value = useMemo<WalletState>(() => ({
    choices,
    chosen: connected?.wallet ?? null,
    provider: connected?.provider ?? null,
    account: connected?.account ?? null,
    chainId: connected?.chainId ?? null,
    connecting: now.status === "connecting",
    message,
    choosing,
    connect: open,
    choose,
    cancelChoice,
    dismiss,
    disconnect,
    switchChain,
  }), [choices, connected, now.status, message, choosing, open, choose, cancelChoice, dismiss, disconnect, switchChain]);

  return (
    <WalletContext.Provider value={value}>
      {children}
      <WalletModal wallet={value} />
    </WalletContext.Provider>
  );
}
