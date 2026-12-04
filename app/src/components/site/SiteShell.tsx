"use client";

import { X } from "lucide-react";
import { MotionConfig } from "motion/react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { MakeAPromise, Navbar } from "../landing/Navbar.tsx";
import { useWallet } from "../useWallet.ts";
import { WalletPill } from "../wallet/WalletPill.tsx";
import { WalletProvider } from "../wallet/WalletProvider.tsx";

function WalletMessage() {
  const wallet = useWallet();
  if (wallet.message === null) return null;
  return (
    <div role="alert" className="mx-3 sm:mx-6 md:mx-10 mb-2 flex items-start gap-3 rounded-[1.2rem] bg-red-50/80 backdrop-blur-xl ring-1 ring-red-700/25 px-4 py-2.5 text-[14px] text-red-900">
      <p className="flex-1 wrap-anywhere">{wallet.message}</p>
      <button type="button" aria-label="Dismiss" onClick={wallet.dismiss} className="shrink-0 p-1 rounded-full hover:bg-white/60 cursor-pointer">
        <X className="w-4 h-4" aria-hidden />
      </button>
    </div>
  );
}

export function SiteShell({ children }: { readonly children: ReactNode }) {
  const workspace = usePathname() === "/app";
  return (
    <MotionConfig reducedMotion="user">
      <WalletProvider>
        {workspace ? (
          <div className="w-full h-dvh p-3 md:p-5 bg-[#f0f0f0] overflow-hidden flex flex-col">
            <WalletMessage />
            {children}
          </div>
        ) : (
        <div className="w-full min-h-screen p-3 md:p-5 bg-[#f0f0f0]">
          <div className="site-backdrop relative w-full max-w-[1536px] min-h-[calc(100vh-1.5rem)] md:min-h-[calc(100vh-2.5rem)] mx-auto rounded-[1.5rem] md:rounded-[3rem] flex flex-col">
            <Navbar right={<div className="flex items-center gap-3"><MakeAPromise className="hidden xl:flex" /><WalletPill /></div>} />
            <WalletMessage />
            {children}
          </div>
        </div>
        )}
      </WalletProvider>
    </MotionConfig>
  );
}
