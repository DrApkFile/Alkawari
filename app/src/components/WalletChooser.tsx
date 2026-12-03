"use client";

import { FALLBACK_NOTE } from "../lib/eip6963.ts";
import type { WalletState } from "./useWallet.ts";

export function WalletChooser({ wallet }: { readonly wallet: WalletState }) {
  if (!wallet.choosing) return null;
  return (
    <div role="dialog" aria-label="Choose a wallet" className="chooser">
      <p>Choose the wallet to use. Every request goes to the one you pick.</p>
      <ul className="ledger">
        {wallet.choices.map((choice) => (
          <li key={choice.id}>
            <button type="button" className="secondary wallet-choice" onClick={() => { wallet.choose(choice.id); }}>
              {choice.icon !== null && <img src={choice.icon} alt="" width={24} height={24} />}
              <span>{choice.name}</span>
            </button>
            {choice.fallback && <span className="small muted">{FALLBACK_NOTE}</span>}
          </li>
        ))}
      </ul>
      <button type="button" className="secondary" onClick={wallet.cancelChoice}>Cancel</button>
    </div>
  );
}
