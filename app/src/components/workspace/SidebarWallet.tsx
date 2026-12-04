"use client";

import { FALLBACK_NOTE } from "../../lib/eip6963.ts";
import { useWallet } from "../useWallet.ts";
import { WalletPill } from "../wallet/WalletPill.tsx";

export function SidebarWallet() {
  const wallet = useWallet();
  const { account, chosen, choices } = wallet;
  return (
    <section aria-label="Wallet" className="px-1 space-y-1.5">
      <WalletPill up />
      {account !== null ? (
        <p className="text-[11px] text-[#5E6470] px-1">
          Connected{chosen === null ? "" : ` with ${chosen.name}`}: <code className="address font-mono break-all">{account}</code>
        </p>
      ) : (
        <p className="text-[11px] text-[#5E6470] px-1">
          {choices.length === 0 ? "No browser wallet found. You can still plan and preview with the DEMO preview wallet; signing needs a wallet."
            : choices.length === 1 && choices[0]?.fallback === true ? FALLBACK_NOTE : `Wallets found: ${choices.map((choice) => choice.name).join(", ")}.`}
        </p>
      )}
    </section>
  );
}
