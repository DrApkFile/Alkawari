"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { chainInfo, deploymentFor } from "../../lib/chains.ts";
import { readRules, type RulePointer } from "../../lib/myRules.ts";
import { liveReadBackIo } from "../../lib/readback.ts";
import { DOT_TEXT, ruleDot, type Dot } from "../../lib/ruleDot.ts";
import { ruleHref } from "../../lib/ruleParams.ts";
import { deploymentOfRecord, readSigned, signedStore, type SignedRecord } from "../../lib/signedRules.ts";
import { MUTED_SMALL } from "../ui/styles.ts";
import { SECTION_TITLE } from "./sidebarStyles.ts";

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
      <h2 id="rules-title" className={SECTION_TITLE}>My promises</h2>
      {rules.length === 0 ? (
        <p className={`${MUTED_SMALL} px-2`}>None yet. Rules you create in this browser are listed here; their status is read from the chain.</p>
      ) : (
        <ul className="space-y-1" data-testid="my-promises">
          {rules.map((rule) => {
            const dot = dots[keyOf(rule)] ?? "unknown";
            const chain = chainInfo(rule.chainId)?.name ?? `chain ${rule.chainId}`;
            return (
              <li key={keyOf(rule)} className="rounded-[1rem] px-2 py-1.5 hover:bg-white/40">
                <Link href={ruleHref(deploymentOfRecord(rule), rule.chainId, rule.ruleId, rule.fromBlock)} className="flex items-start gap-2 no-underline!">
                  <span title={DOT_TEXT[dot]} className={`mt-1.5 w-2 h-2 shrink-0 rounded-full ${DOT_TONE[dot]}`} aria-hidden />
                  <span className="min-w-0 text-[13px] leading-snug line-clamp-2 wrap-anywhere">{summaryOf(rule, signed)}</span>
                  <span className="sr-only">, {DOT_TEXT[dot]}</span>
                </Link>
                <div className="flex items-center gap-2 pl-4 mt-0.5 text-[11px] text-[#5E6470]">
                  <span className="rounded-full bg-white/60 px-2 py-0.5">{chain}</span>
                  <Link href={ruleHref(deploymentOfRecord(rule), rule.chainId, rule.ruleId, rule.fromBlock, true)}>Receipt</Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className={`${MUTED_SMALL} px-2 mt-1`}>Rules made elsewhere with this wallet are not listed yet.</p>
    </section>
  );
}
