"use client";

import { FALLBACK_NOTE } from "../lib/eip6963.ts";
import { chainBadge } from "../lib/walletChain.ts";
import { Panel } from "./ui/Panel.tsx";
import { PillButton } from "./ui/PillButton.tsx";
import { ADDRESS, BAD, MUTED, MUTED_SMALL, TAG } from "./ui/styles.ts";
import type { WalletState } from "./useWallet.ts";
import { badgeText } from "./wallet/WalletPill.tsx";

export function WalletBar({ wallet }: { readonly wallet: WalletState }) {
  const { account, chosen, choices } = wallet;
  const badge = chainBadge(wallet.chainId);
  return (
    <Panel label="Wallet">
      <p className={TAG}>Testnet only: Base Sepolia and Unichain Sepolia, with test USDC.</p>
      {account !== null ? (
        <>
          <p>
            Connected{chosen === null ? "" : ` with ${chosen.name}`}: <code className={ADDRESS}>{account}</code>
          </p>
          <p className={`${MUTED_SMALL} mt-1`}>
            Network: <span className={badge.kind === "wrong" ? BAD : ""}>{badgeText(badge)}</span>. Use the wallet menu at the top to switch network or disconnect.
          </p>
        </>
      ) : (
        <div className="space-y-2">
          <PillButton onClick={wallet.connect} disabled={wallet.connecting}>{wallet.connecting ? "Connecting…" : "Connect wallet"}</PillButton>
          <p className={MUTED_SMALL}>
            {choices.length === 0
              ? "No browser wallet found. You can still plan and preview below with the DEMO preview wallet; signing needs a wallet."
              : choices.length === 1 && choices[0]?.fallback === true ? FALLBACK_NOTE : `Wallets found: ${choices.map((choice) => choice.name).join(", ")}.`}
          </p>
        </div>
      )}
      {chosen?.fallback === true && account !== null && <p className={`${MUTED} text-[13px]`}>{FALLBACK_NOTE}</p>}
    </Panel>
  );
}
