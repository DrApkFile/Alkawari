"use client";

import { ReceiptText, RefreshCw } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { chainInfo } from "../../lib/chains.ts";
import { discoveryComplete, walletRuleKey } from "../../lib/discovery.ts";
import { walletRuleLabel } from "../../lib/discoveryLive.ts";
import { DOT_TEXT, ruleDot, type Dot } from "../../lib/ruleDot.ts";
import { ruleHref } from "../../lib/ruleParams.ts";
import { useWallet } from "../useWallet.ts";
import { InfoTip } from "./InfoTip.tsx";
import { CHAIN_CHIP, ROW, SECTION_LABEL } from "./sidebarStyles.ts";
import { useWalletRules } from "./useWalletRules.ts";

const DOT_TONE: Readonly<Record<Dot, string>> = {
  active: "bg-emerald-600", paused: "bg-amber-500", cancelled: "bg-red-700", expired: "bg-[#5E6470]", unknown: "bg-transparent ring-1 ring-[#5E6470]",
};

export function SidebarRules() {
  const pathname = usePathname();
  const wallet = useWallet();
  const discovery = useWalletRules(wallet.account);
  const state = discovery.state;
  const complete = state !== null && discoveryComplete(state);
  const rows = state?.rules ?? [];
  const errors = state?.cursors.filter((cursor) => cursor.error !== null) ?? [];

  return (
    <section aria-labelledby="rules-title">
      <div className="flex items-center gap-1 px-2 h-7">
        <h2 id="rules-title" className={SECTION_LABEL}>My promises</h2>
        <InfoTip label="About My promises">Read directly from the executors for your connected wallet, including promises created in another browser. Older rules are checked in pages.</InfoTip>
        {wallet.account !== null && <button type="button" aria-label="Refresh my promises" disabled={discovery.busy} onClick={discovery.refresh} className="ml-auto rounded-lg p-1 hover:bg-white/60 disabled:opacity-40"><RefreshCw className="w-3.5 h-3.5" aria-hidden /></button>}
      </div>
      {wallet.account === null ? <p className="px-2 py-1 text-[13px] text-[#5E6470]">Connect your wallet to find your promises on chain.</p> : (
        <>
          <label className="flex gap-2 items-center px-2 py-1 text-[12px] text-[#5E6470]"><input type="checkbox" checked={discovery.previous} disabled={discovery.busy} onChange={(event) => { discovery.setPrevious(event.target.checked); }} />Include previous deployments</label>
          {rows.length === 0 && <p className="px-2 py-1 text-[13px] text-[#5E6470]">{discovery.busy ? "Looking for your promises…" : complete ? "No promises found for this wallet." : "No promises found in the rules checked so far."}</p>}
          <ul data-testid="my-promises">
            {rows.map((row) => {
              const target = row.target;
              const dot = ruleDot(row.rule, row.chainNow);
              const label = walletRuleLabel(row);
              const href = ruleHref(target.deployment, target.chainId, row.ruleId, null);
              const chain = chainInfo(target.chainId)?.name.replace(" Sepolia", "") ?? `chain ${target.chainId}`;
              return (
                <li key={walletRuleKey(row)} className="group relative">
                  <Link href={href} aria-current={pathname === href ? "page" : undefined} className={`${ROW} pr-8`} title={`${label}; rule ${row.ruleId.toString()}, deployment ${target.deployment}`}>
                    <span title={DOT_TEXT[dot]} className={`w-2 h-2 shrink-0 rounded-full ${DOT_TONE[dot]}`} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                    <span className="sr-only">, {DOT_TEXT[dot]}{target.current ? "" : ", previous deployment"}</span>
                    <span className={CHAIN_CHIP}>{chain}</span>
                  </Link>
                  <Link href={ruleHref(target.deployment, target.chainId, row.ruleId, null, true)} aria-label={`Receipt for rule ${row.ruleId.toString()} on ${chain}, deployment ${target.deployment}`} title="Receipt" className="absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded-lg hover:bg-white/80"><ReceiptText className="w-3.5 h-3.5" aria-hidden /></Link>
                </li>
              );
            })}
          </ul>
          {errors.map((cursor) => <p key={`${cursor.target.deployment}:${cursor.target.chainId}`} className="px-2 py-1 text-[12px] text-amber-900" role="status">{chainInfo(cursor.target.chainId)?.name}: {cursor.error}</p>)}
          {!complete && !discovery.busy && <button type="button" className={`${ROW} text-[12px]`} onClick={discovery.older}>{errors.length > 0 ? "Retry reading promises" : "Read older promises"}</button>}
          {discovery.busy && rows.length > 0 && <p className="px-2 text-[12px] text-[#5E6470]" role="status">Reading promises…</p>}
        </>
      )}
    </section>
  );
}
