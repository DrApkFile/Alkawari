"use client";

import { ChevronsUpDown, Wallet } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { chainBadge, shortAddress } from "../../lib/walletChain.ts";
import { useWallet } from "../useWallet.ts";
import { badgeText } from "../wallet/WalletPill.tsx";
import { WalletMenu } from "../wallet/WalletMenu.tsx";
import { addressGradient } from "./avatar.ts";
import { ICON, ROW } from "./sidebarStyles.ts";

function useDismiss(open: boolean, close: () => void) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    const onClick = (event: MouseEvent) => { if (event.target instanceof Node && root.current?.contains(event.target) !== true) close(); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [open, close]);
  return root;
}

export function SidebarWallet({ rail }: { readonly rail: boolean }) {
  const wallet = useWallet();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useDismiss(open, () => { setOpen(false); });
  const { account } = wallet;
  useEffect(() => { if (account === null) setOpen(false); }, [account]);

  if (account === null) {
    return (
      <section aria-label="Wallet">
        <button type="button" onClick={wallet.connect} disabled={wallet.connecting} aria-label={wallet.connecting ? "Connecting…" : "Connect wallet"} className={`${ROW} ${rail ? "justify-center" : ""} disabled:opacity-60`}>
          <span className="w-6 h-6 shrink-0 rounded-full bg-[rgba(30,50,90,0.85)] text-white flex items-center justify-center"><Wallet className="w-3.5 h-3.5" aria-hidden /></span>
          {!rail && <span className="flex-1">{wallet.connecting ? "Connecting…" : "Connect wallet"}</span>}
        </button>
      </section>
    );
  }
  const badge = chainBadge(wallet.chainId);
  const wrong = badge.kind === "wrong";
  return (
    <section aria-label="Wallet">
      <div ref={root} className="relative">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={menuId}
          aria-label={`Wallet ${account}, ${badgeText(badge)}`}
          onClick={() => { setOpen(!open); }}
          className={`${ROW} ${rail ? "justify-center" : ""} ${wrong ? "ring-1 ring-red-700/40" : ""}`}
        >
          <span className="w-6 h-6 shrink-0 rounded-full" style={{ backgroundImage: addressGradient(account) }} aria-hidden />
          <span className={rail ? "sr-only" : "flex flex-1 min-w-0 items-center gap-2"}>
            <span data-testid="wallet-short" className="font-mono text-[12px] truncate">{shortAddress(account)}</span>
            <span data-testid="chain-badge" className={`shrink-0 rounded-md px-1.5 py-px text-[10px] ${wrong ? "bg-red-700 text-white" : badge.kind === "unknown" ? "bg-amber-300/50 text-amber-950" : "bg-white/60 text-[#5E6470]"}`}>{badgeText(badge)}</span>
          </span>
          {!rail && <ChevronsUpDown className={`${ICON} text-[rgba(30,50,90,0.5)]`} aria-hidden />}
        </button>
        {open && <WalletMenu id={menuId} wallet={wallet} account={account} badge={badge} onClose={() => { setOpen(false); }} up />}
      </div>
    </section>
  );
}
