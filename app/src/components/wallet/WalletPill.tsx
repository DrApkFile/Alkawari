"use client";

import { ArrowUpRight, ChevronDown, Wallet } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { chainBadge, shortAddress, type ChainBadge } from "../../lib/walletChain.ts";
import { useWallet } from "../useWallet.ts";
import { WalletMenu } from "./WalletMenu.tsx";

const BADGE_TONE: Readonly<Record<ChainBadge["kind"], string>> = {
  supported: "bg-emerald-500/20 text-emerald-50",
  wrong: "bg-red-500/80 text-white",
  unknown: "bg-amber-400/40 text-amber-50",
};

export function badgeText(badge: ChainBadge): string {
  if (badge.kind === "supported") return badge.name;
  return badge.kind === "wrong" ? "Wrong network" : "Network unknown";
}

function Badge({ badge }: { readonly badge: ChainBadge }) {
  return (
    <span data-testid="chain-badge" className={`rounded-full px-2 py-0.5 text-[11px] md:text-xs ${BADGE_TONE[badge.kind]} ${badge.kind === "supported" ? "hidden sm:inline" : ""}`}>
      {badgeText(badge)}
    </span>
  );
}

function ConnectButton() {
  const wallet = useWallet();
  return (
    <motion.button
      type="button"
      onClick={wallet.connect}
      disabled={wallet.connecting}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      className="flex items-center bg-[rgba(30,50,90,0.8)] text-white rounded-full pl-2 pr-4 md:pr-6 py-1.5 md:py-2 gap-2 md:gap-3 hover:bg-[rgba(30,50,90,1)] transition-colors cursor-pointer disabled:opacity-60"
    >
      <span className="bg-white/20 p-1 md:p-1.5 rounded-full flex items-center justify-center">
        <ArrowUpRight className="w-4 h-4 md:w-5 md:h-5 text-white" aria-hidden />
      </span>
      <span className="text-xs md:text-sm font-normal">{wallet.connecting ? "Connecting…" : "Connect wallet"}</span>
    </motion.button>
  );
}

export function WalletPill({ up = false }: { readonly up?: boolean }) {
  const wallet = useWallet();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);
  const { account } = wallet;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    const onClick = (event: MouseEvent) => { if (event.target instanceof Node && root.current?.contains(event.target) !== true) setOpen(false); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  useEffect(() => { if (account === null) setOpen(false); }, [account]);

  if (account === null) return <ConnectButton />;
  const badge = chainBadge(wallet.chainId);
  const icon = wallet.chosen?.icon ?? null;
  return (
    <div ref={root} className="relative">
      <motion.button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Wallet ${account}, ${badgeText(badge)}`}
        onClick={() => { setOpen(!open); }}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        className={`flex items-center rounded-full pl-1.5 pr-3 py-1.5 gap-2 text-white transition-colors cursor-pointer ${badge.kind === "wrong" ? "bg-red-800/90 hover:bg-red-900" : "bg-[rgba(30,50,90,0.8)] hover:bg-[rgba(30,50,90,1)]"}`}
      >
        <span className="w-6 h-6 md:w-7 md:h-7 bg-white/20 rounded-full flex items-center justify-center overflow-hidden">
          {icon !== null ? <img src={icon} alt="" width={20} height={20} /> : <Wallet className="w-4 h-4" aria-hidden />}
        </span>
        <span data-testid="wallet-short" className={`font-mono text-xs md:text-sm ${badge.kind === "wrong" ? "hidden sm:inline" : ""}`}>{shortAddress(account)}</span>
        <Badge badge={badge} />
        <ChevronDown className={`w-4 h-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </motion.button>
      {open && <WalletMenu id={menuId} wallet={wallet} account={account} badge={badge} onClose={() => { setOpen(false); }} up={up} />}
    </div>
  );
}
