"use client";

import { useCallback, useEffect, useState } from "react";
import { getAddress, type Address, type EIP1193Provider } from "viem";
import { connectWallet, injectedProvider } from "../lib/wallet.ts";

export interface WalletState {
  readonly provider: EIP1193Provider | null;
  readonly account: Address | null;
  readonly message: string | null;
  readonly connect: () => void;
}

export function useWallet(): WalletState {
  const [provider, setProvider] = useState<EIP1193Provider | null>(null);
  const [account, setAccount] = useState<Address | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const found = injectedProvider();
    setProvider(found);
    if (found === null) return;
    const onAccounts = (accounts: readonly string[]) => {
      const first = accounts[0];
      setAccount(first === undefined ? null : getAddress(first));
    };
    found.on("accountsChanged", onAccounts);
    return () => {
      found.removeListener("accountsChanged", onAccounts);
    };
  }, []);

  const connect = useCallback(() => {
    if (provider === null) return;
    void connectWallet(provider).then((result) => {
      if (result.ok) {
        setAccount(result.value);
        setMessage(null);
      } else {
        setMessage(result.message);
      }
    });
  }, [provider]);

  return { provider, account, message, connect };
}
