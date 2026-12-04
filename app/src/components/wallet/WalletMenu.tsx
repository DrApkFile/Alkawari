"use client";

import { Check, Copy, ExternalLink, LogOut, Repeat } from "lucide-react";
import { useState } from "react";
import type { Address } from "viem";
import { addressUrl, walletChains, type ChainBadge } from "../../lib/walletChain.ts";
import type { WalletState } from "../useWallet.ts";
import { GLASS_MENU, MENU_ITEM, MUTED_SMALL } from "../ui/styles.ts";

interface Props {
  readonly id: string;
  readonly wallet: WalletState;
  readonly account: Address;
  readonly badge: ChainBadge;
  readonly onClose: () => void;
  readonly up?: boolean;
}

type Copied = "idle" | "copied" | "failed";

export function WalletMenu({ id, wallet, account, badge, onClose, up = false }: Props) {
  const [copied, setCopied] = useState<Copied>("idle");
  const explorer = addressUrl(wallet.chainId, account);

  function copy() {
    navigator.clipboard.writeText(account).then(() => { setCopied("copied"); }, () => { setCopied("failed"); });
  }

  return (
    <div id={id} role="menu" aria-label="Wallet" className={`absolute z-30 ${up ? "left-0 bottom-full mb-2" : "right-0 top-full mt-2"} w-[min(18rem,calc(100vw-1.5rem))] p-2 ${GLASS_MENU}`}>
      <div className="px-3 pt-1 pb-2">
        <p className="text-[13px] text-[rgba(30,50,90,0.95)]">{wallet.chosen?.name ?? "Wallet"}</p>
        <p className="font-mono text-[12px] text-[#5E6470] wrap-anywhere">{account}</p>
        {badge.kind === "wrong" && <p role="alert" className="mt-1 text-[13px] text-red-800">Wrong network (chain {badge.chainId}). Alkawari works on Base Sepolia and Unichain Sepolia; switch below.</p>}
      </div>
      <button type="button" role="menuitem" className={MENU_ITEM} onClick={copy}>
        {copied === "copied" ? <Check className="w-4 h-4" aria-hidden /> : <Copy className="w-4 h-4" aria-hidden />}
        {copied === "copied" ? "Copied" : copied === "failed" ? "Could not copy; select the address above" : "Copy address"}
      </button>
      {explorer !== null && (
        <a role="menuitem" href={explorer} target="_blank" rel="noopener noreferrer" className={MENU_ITEM}>
          <ExternalLink className="w-4 h-4" aria-hidden /> View on explorer
        </a>
      )}
      <p className={`${MUTED_SMALL} px-3 pt-2`}>Switch network</p>
      {walletChains().map((chain) => {
        const current = badge.kind === "supported" && badge.chainId === chain.chainId;
        return (
          <button key={chain.chainId} type="button" role="menuitem" disabled={current} className={`${MENU_ITEM} disabled:opacity-60 disabled:cursor-default`} onClick={() => { wallet.switchChain(chain.chainId); onClose(); }}>
            <Repeat className="w-4 h-4" aria-hidden /> {chain.name}{current ? " (current)" : ""}
          </button>
        );
      })}
      <div className="my-1 border-t border-[rgba(30,50,90,0.1)]" />
      <button type="button" role="menuitem" className={`${MENU_ITEM} text-red-800!`} onClick={() => { wallet.disconnect(); onClose(); }}>
        <LogOut className="w-4 h-4" aria-hidden /> Disconnect
      </button>
    </div>
  );
}
