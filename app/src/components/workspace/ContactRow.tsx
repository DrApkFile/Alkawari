"use client";

import { Check, X } from "lucide-react";
import { useState } from "react";
import { getAddress } from "viem";
import { shortAddress } from "../../lib/walletChain.ts";
import { initials } from "./avatar.ts";
import { ROW } from "./sidebarStyles.ts";

interface Props {
  readonly label: string;
  readonly address: string;
  readonly onRemove: (() => void) | null;
}

export function ContactRow({ label, address, onRemove }: Props) {
  const [copied, setCopied] = useState<"idle" | "copied" | "failed">("idle");
  function copy() {
    navigator.clipboard.writeText(address).then(() => { setCopied("copied"); }, () => { setCopied("failed"); });
    setTimeout(() => { setCopied("idle"); }, 1500);
  }
  return (
    <li className="group relative">
      <button type="button" className={ROW} title={address} onClick={copy} aria-label={`Copy ${label}'s address ${address}`}>
        <span className="w-6 h-6 shrink-0 rounded-full bg-[rgba(30,50,90,0.12)] text-[10px] font-medium flex items-center justify-center" aria-hidden>{initials(label)}</span>
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <code className="address font-mono text-[11px] text-[#5E6470]">{copied === "copied" ? <span className="inline-flex items-center gap-1 text-emerald-800"><Check className="w-3 h-3" aria-hidden />Copied</span> : copied === "failed" ? "Copy failed" : shortAddress(getAddress(address))}</code>
        <span className="sr-only">{address}</span>
      </button>
      {onRemove !== null && (
        <button type="button" aria-label={`Remove ${label}`} onClick={onRemove} className="absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded-lg bg-white/80 text-red-800 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer">
          <X className="w-3 h-3" aria-hidden />
        </button>
      )}
    </li>
  );
}
