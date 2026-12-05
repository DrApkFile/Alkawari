"use client";

import { useEffect, useState } from "react";
import { browserStore } from "../../lib/addressBook.ts";
import { readWalletCalls, WALLET_CALLS_CHANGED, type WalletCallRead } from "../../lib/walletCallStore.ts";

export function useGoalJournal() {
  const [journal, setJournal] = useState<WalletCallRead>({ ok: false });
  useEffect(() => {
    const read = () => { setJournal(readWalletCalls(browserStore())); };
    read();
    window.addEventListener(WALLET_CALLS_CHANGED, read);
    return () => { window.removeEventListener(WALLET_CALLS_CHANGED, read); };
  }, []);
  return journal;
}
