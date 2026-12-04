"use client";

import { ArrowUpRight, Wallet, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef } from "react";
import { FALLBACK_NOTE, INSTALL_WALLET_URL } from "../../lib/eip6963.ts";
import type { WalletState } from "../useWallet.ts";
import { MUTED_SMALL } from "../ui/styles.ts";

const ROW = "flex w-full items-center gap-3 rounded-full bg-white/70 hover:bg-white transition-colors pl-2 pr-5 py-2 text-left text-[15px] text-[rgba(30,50,90,0.95)] cursor-pointer";

function Choices({ wallet }: { readonly wallet: WalletState }) {
  if (wallet.choices.length === 0) {
    return (
      <div data-testid="no-wallet" className="space-y-3">
        <p className="text-[rgba(30,50,90,0.95)]">No wallet found in this browser.</p>
        <p className={MUTED_SMALL}>Install a browser wallet, reload this page, and it will be listed here. You can still plan and preview with the DEMO preview wallet; signing needs a wallet.</p>
        <a href={INSTALL_WALLET_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-white pl-1.5 pr-5 py-1.5 text-[14px] text-[rgba(30,50,90,0.9)] no-underline!">
          <span className="bg-[rgba(30,50,90,0.1)] p-1 rounded-full"><ArrowUpRight className="w-4 h-4" aria-hidden /></span>
          Find a wallet
        </a>
      </div>
    );
  }
  return (
    <ul className="space-y-2" aria-label="Installed wallets">
      {wallet.choices.map((choice) => (
        <li key={choice.id}>
          <button type="button" className={ROW} onClick={() => { wallet.choose(choice.id); }}>
            <span className="w-8 h-8 shrink-0 rounded-full bg-[rgba(30,50,90,0.08)] flex items-center justify-center overflow-hidden">
              {choice.icon !== null ? <img src={choice.icon} alt="" width={24} height={24} /> : <Wallet className="w-4 h-4" aria-hidden />}
            </span>
            <span className="min-w-0 wrap-anywhere">{choice.name}</span>
          </button>
          {choice.fallback && <p className={`${MUTED_SMALL} px-3 pt-1`}>{FALLBACK_NOTE}</p>}
        </li>
      ))}
    </ul>
  );
}

export function WalletModal({ wallet }: { readonly wallet: WalletState }) {
  const dialog = useRef<HTMLDivElement>(null);
  const { choosing, cancelChoice } = wallet;

  useEffect(() => {
    if (!choosing) return;
    const previous = document.activeElement;
    dialog.current?.querySelector<HTMLElement>("li button, [data-testid='no-wallet'] a")?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") cancelChoice(); };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [choosing, cancelChoice]);

  return (
    <AnimatePresence>
      {choosing && (
        <motion.div
          key="wallet-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 bg-[rgba(30,50,90,0.25)] backdrop-blur-sm"
          onClick={(event) => { if (event.target === event.currentTarget) cancelChoice(); }}
        >
          <motion.div
            ref={dialog}
            role="dialog"
            aria-modal="true"
            aria-label="Choose a wallet"
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="w-full max-w-md rounded-[1.5rem] md:rounded-[2.2rem] bg-white/75 backdrop-blur-xl border border-white/50 p-5 md:p-6 shadow-[0_24px_60px_rgba(30,50,90,0.25)] text-[rgba(30,50,90,0.9)]"
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="text-xl md:text-2xl font-normal tracking-tight text-[rgba(30,50,90,0.95)]">Connect a wallet</h2>
                <p className={MUTED_SMALL}>Every request goes to the wallet you pick. Testnet only: Base Sepolia and Unichain Sepolia.</p>
              </div>
              <button type="button" aria-label="Close" onClick={cancelChoice} className="shrink-0 p-2 rounded-full bg-white/70 hover:bg-white cursor-pointer">
                <X className="w-4 h-4" aria-hidden />
              </button>
            </div>
            <Choices wallet={wallet} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
