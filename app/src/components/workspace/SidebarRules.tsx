"use client";

import { ReceiptText } from "lucide-react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { chainInfo, deploymentFor } from "../../lib/chains.ts";
import { readRules, type RulePointer } from "../../lib/myRules.ts";
import { liveReadBackIo } from "../../lib/readback.ts";
import { DOT_TEXT, ruleDot, type Dot } from "../../lib/ruleDot.ts";
import { ruleHref } from "../../lib/ruleParams.ts";
import { deploymentOfRecord, readSigned, signedStore, type SignedRecord } from "../../lib/signedRules.ts";
import { InfoTip } from "./InfoTip.tsx";
import { CHAIN_CHIP, ROW, SECTION_LABEL } from "./sidebarStyles.ts";

const DOT_TONE: Readonly<Record<Dot, string>> = {
  active: "bg-emerald-600",
  paused: "bg-amber-500",
  cancelled: "bg-red-700",
  expired: "bg-[#5E6470]",
  unknown: "bg-transparent ring-1 ring-[#5E6470]",
};

const keyOf = (rule: { readonly deployment?: number | undefined; readonly chainId: number; readonly ruleId: string }) => `${deploymentOfRecord(rule)}:${rule.chainId}:${rule.ruleId}`;

async function readDot(rule: RulePointer): Promise<Dot> {
  const deployment = deploymentFor(deploymentOfRecord(rule), rule.chainId);
  if (deployment === null) return "unknown";
  const id = BigInt(rule.ruleId);
  const read = deployment.abi === "v3" ? liveReadBackIo.getRuleView(rule.chainId, deployment.executor, id) : liveReadBackIo.getRule(rule.chainId, deployment.executor, id);
  const [chainRule, now] = await Promise.all([read, liveReadBackIo.latestTimestamp(rule.chainId)]);
  return ruleDot(chainRule, now);
}

function summaryOf(rule: RulePointer, signed: readonly SignedRecord[]): string {
  const record = signed.find((item) => keyOf(item) === keyOf(rule));
  return record === undefined ? `Rule ${rule.ruleId}` : record.summary;
}

export function SidebarRules() {
  const pathname = usePathname();
  const [rules, setRules] = useState<readonly RulePointer[]>([]);
  const [signed, setSigned] = useState<readonly SignedRecord[]>([]);
  const [dots, setDots] = useState<Readonly<Record<string, Dot>>>({});

  useEffect(() => {
    const found = readRules();
    setRules(found);
    const read = readSigned(signedStore());
    setSigned(read.ok ? read.records : []);
    for (const rule of found) {
      readDot(rule).then(
        (dot) => { setDots((current) => ({ ...current, [keyOf(rule)]: dot })); },
        () => { setDots((current) => ({ ...current, [keyOf(rule)]: "unknown" })); },
      );
    }
  }, []);

  return (
    <section aria-labelledby="rules-title">
      <div className="flex items-center gap-1 px-2 h-7">
        <h2 id="rules-title" className={SECTION_LABEL}>My promises</h2>
        <InfoTip label="About My promises">Rules created in this browser. Each status dot is read from the chain. Rules made with this wallet in another browser are not listed yet.</InfoTip>
      </div>
      {rules.length === 0 ? (
        <p className="px-2 py-1 text-[13px] text-[rgba(30,50,90,0.6)]">No promises yet</p>
      ) : (
        <ul data-testid="my-promises">
          {rules.map((rule) => {
            const dot = dots[keyOf(rule)] ?? "unknown";
            const href = ruleHref(deploymentOfRecord(rule), rule.chainId, rule.ruleId, rule.fromBlock);
            const chain = chainInfo(rule.chainId)?.name.replace(" Sepolia", "") ?? `chain ${rule.chainId}`;
            return (
              <li key={keyOf(rule)} className="group relative">
                <Link href={href} aria-current={pathname === href.split("?")[0] ? "page" : undefined} className={`${ROW} pr-8`} title={summaryOf(rule, signed)}>
                  <span title={DOT_TEXT[dot]} className={`w-2 h-2 shrink-0 rounded-full ${DOT_TONE[dot]}`} aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{summaryOf(rule, signed)}</span>
                  <span className="sr-only">, {DOT_TEXT[dot]}</span>
                  <span className={CHAIN_CHIP}>{chain}</span>
                </Link>
                <Link href={ruleHref(deploymentOfRecord(rule), rule.chainId, rule.ruleId, rule.fromBlock, true)} aria-label={`Receipt for rule ${rule.ruleId}`} title="Receipt" className="absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded-lg hover:bg-white/80">
                  <ReceiptText className="w-3.5 h-3.5" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
