"use client";

import type { Address } from "viem";

interface Props {
  readonly hasProvider: boolean;
  readonly account: Address | null;
  readonly message: string | null;
  readonly onConnect: () => void;
}

export function WalletBar({ hasProvider, account, message, onConnect }: Props) {
  return (
    <section className="panel wallet" aria-label="Wallet">
      <p className="tag">Testnet only: Base Sepolia and Unichain Sepolia, with test USDC.</p>
      {account !== null ? (
        <p>
          Connected: <code className="address">{account}</code>
        </p>
      ) : hasProvider ? (
        <button type="button" onClick={onConnect}>Connect wallet</button>
      ) : (
        <p className="muted">No browser wallet found. Install one (for example MetaMask) to plan and sign. You can still read any rule&rsquo;s status.</p>
      )}
      {message !== null && <p className="error" role="alert">{message}</p>}
    </section>
  );
}
