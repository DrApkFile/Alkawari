"use client";

import { FALLBACK_NOTE } from "../lib/eip6963.ts";
import type { WalletState } from "./useWallet.ts";
import { WalletChooser } from "./WalletChooser.tsx";

export function WalletBar({ wallet }: { readonly wallet: WalletState }) {
  const { account, chosen, choices } = wallet;
  return (
    <section className="panel wallet" aria-label="Wallet">
      <p className="tag">Testnet only: Base Sepolia and Unichain Sepolia, with test USDC.</p>
      {account !== null ? (
        <p>
          Connected{chosen === null ? "" : ` with ${chosen.name}`}: <code className="address">{account}</code>
        </p>
      ) : choices.length > 0 ? (
        <>
          <button type="button" onClick={wallet.connect}>Connect wallet</button>
          <p className="small muted">
            {choices.length === 1 && choices[0]?.fallback === true ? FALLBACK_NOTE : `Wallets found: ${choices.map((choice) => choice.name).join(", ")}.`}
          </p>
        </>
      ) : (
        <p className="muted">No browser wallet found. You can still plan and preview below with the DEMO preview wallet; signing needs a wallet.</p>
      )}
      {chosen?.fallback === true && account !== null && <p className="small muted">{FALLBACK_NOTE}</p>}
      <WalletChooser wallet={wallet} />
      {wallet.message !== null && <p className="error" role="alert">{wallet.message}</p>}
    </section>
  );
}
