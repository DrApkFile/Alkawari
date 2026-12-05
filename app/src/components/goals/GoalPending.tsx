"use client";

import { useEffect, useState } from "react";
import { isAddressEqual } from "viem";
import { browserStore } from "../../lib/addressBook.ts";
import { readWalletCalls, WALLET_CALLS_CHANGED, type PendingWalletCall } from "../../lib/walletCallStore.ts";
import { GOALS_CHANGED, confirmsGoalAction } from "../../lib/goals/actions.ts";
import { confirmsAllowance } from "../../lib/funding.ts";
import { useWallet } from "../useWallet.ts";
import { WalletCallButton } from "../wallet/WalletCallButton.tsx";
import { Panel } from "../ui/Panel.tsx";
import { H2, MUTED_SMALL, NOTICE } from "../ui/styles.ts";

export function GoalPending({ exclude = [] }: { readonly exclude?: readonly string[] }) {
  const wallet = useWallet();
  const [calls, setCalls] = useState<readonly PendingWalletCall[]>([]);
  const [available, setAvailable] = useState(true);
  useEffect(() => {
    const read = () => {
      const result = readWalletCalls(browserStore());
      setAvailable(result.ok);
      setCalls(result.ok ? result.calls.filter((call) => call.scope.startsWith("goals:")) : []);
    };
    read();
    window.addEventListener(GOALS_CHANGED, read);
    window.addEventListener(WALLET_CALLS_CHANGED, read);
    return () => { window.removeEventListener(GOALS_CHANGED, read); window.removeEventListener(WALLET_CALLS_CHANGED, read); };
  }, [wallet.account]);
  const visible = calls.filter((call) => wallet.account !== null && isAddressEqual(call.account, wallet.account) && !exclude.includes(call.scope));
  if (available && visible.length === 0) return null;
  return <Panel labelledBy="goal-pending-title"><h2 id="goal-pending-title" className={H2}>Recover unfinished goals transactions</h2><p className={MUTED_SMALL}>These hashes were saved in this browser. Rechecking reads the chain and never submits the transaction again.</p>{!available && <p className={NOTICE}>The transaction journal could not be read. New actions stay blocked until storage is readable.</p>}{visible.map((call) => <WalletCallButton key={call.scope} scope={call.scope} account={call.account} label={call.label} request={null} confirm={call.scope.endsWith(":approve") ? confirmsAllowance : confirmsGoalAction} onConfirmed={() => { window.dispatchEvent(new Event(GOALS_CHANGED)); }} />)}</Panel>;
}
