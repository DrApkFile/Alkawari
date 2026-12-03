"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getAddress, type Address, type EIP1193Provider } from "viem";
import { addAnnounced, listenForWallets, walletChoices, type WalletChoice } from "../lib/eip6963.ts";
import { connectWallet } from "../lib/wallet.ts";

export interface WalletState {
  readonly choices: readonly WalletChoice[];
  readonly chosen: WalletChoice | null;
  readonly provider: EIP1193Provider | null;
  readonly account: Address | null;
  readonly message: string | null;
  readonly choosing: boolean;
  readonly connect: () => void;
  readonly choose: (id: string) => void;
  readonly cancelChoice: () => void;
}

export function useWallet(): WalletState {
  const [announced, setAnnounced] = useState<readonly WalletChoice[]>([]);
  const [injected, setInjected] = useState<unknown>(null);
  const [chosen, setChosen] = useState<WalletChoice | null>(null);
  const [account, setAccount] = useState<Address | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);

  useEffect(() => {
    setInjected(Reflect.get(window, "ethereum"));
    return listenForWallets(window, (choice) => { setAnnounced((list) => addAnnounced(list, choice)); });
  }, []);

  const choices = useMemo(() => walletChoices(announced, injected), [announced, injected]);

  useEffect(() => {
    if (chosen === null) return;
    const onAccounts = (accounts: readonly string[]) => {
      const first = accounts[0];
      setAccount(first === undefined ? null : getAddress(first));
    };
    chosen.provider.on("accountsChanged", onAccounts);
    return () => { chosen.provider.removeListener("accountsChanged", onAccounts); };
  }, [chosen]);

  const connectTo = useCallback((choice: WalletChoice) => {
    setChoosing(false);
    void connectWallet(choice.provider).then((result) => {
      if (result.ok) {
        setChosen(choice);
        setAccount(result.value);
        setMessage(null);
      } else {
        setMessage(result.message);
      }
    });
  }, []);

  const connect = useCallback(() => {
    const [only, ...rest] = choices;
    if (only !== undefined && rest.length === 0) connectTo(only);
    else if (only !== undefined) setChoosing(true);
  }, [choices, connectTo]);

  const choose = useCallback((id: string) => {
    const found = choices.find((choice) => choice.id === id);
    if (found !== undefined) connectTo(found);
  }, [choices, connectTo]);

  return {
    choices,
    chosen,
    provider: chosen?.provider ?? null,
    account,
    message,
    choosing,
    connect,
    choose,
    cancelChoice: () => { setChoosing(false); },
  };
}
