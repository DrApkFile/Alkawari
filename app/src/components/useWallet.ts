"use client";

import { createContext, useContext } from "react";
import type { Address, EIP1193Provider } from "viem";
import type { WalletChoice } from "../lib/eip6963.ts";

export interface WalletState {
  readonly choices: readonly WalletChoice[];
  readonly chosen: WalletChoice | null;
  readonly provider: EIP1193Provider | null;
  readonly account: Address | null;
  readonly chainId: number | null;
  readonly connecting: boolean;
  readonly message: string | null;
  readonly choosing: boolean;
  readonly connect: () => void;
  readonly choose: (id: string) => void;
  readonly cancelChoice: () => void;
  readonly dismiss: () => void;
  readonly disconnect: () => void;
  readonly switchChain: (chainId: number) => void;
}

export const WalletContext = createContext<WalletState | null>(null);

export function useWallet(): WalletState {
  const wallet = useContext(WalletContext);
  if (wallet === null) throw new Error("useWallet must be used inside WalletProvider");
  return wallet;
}
