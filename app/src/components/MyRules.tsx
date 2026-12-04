"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { chainInfo } from "../lib/chains.ts";
import { readRules, type RulePointer } from "../lib/myRules.ts";
import { ruleHref } from "../lib/ruleParams.ts";
import { deploymentOfRecord } from "../lib/signedRules.ts";
import { Panel } from "./ui/Panel.tsx";
import { H2, LEDGER, MUTED } from "./ui/styles.ts";

export function MyRules() {
  const [rules, setRules] = useState<readonly RulePointer[]>([]);

  useEffect(() => {
    setRules(readRules());
  }, []);

  return (
    <Panel labelledBy="rules-title">
      <h2 id="rules-title" className={H2}>Rules made in this browser</h2>
      {rules.length === 0 ? (
        <p className={MUTED}>None yet. A rule you create here is listed so you can find its status page again; the status itself is read from the chain.</p>
      ) : (
        <ul className={LEDGER}>
          {rules.map((rule) => (
            <li key={`${deploymentOfRecord(rule)}:${rule.chainId}:${rule.ruleId}`}>
              <Link href={ruleHref(deploymentOfRecord(rule), rule.chainId, rule.ruleId, rule.fromBlock)}>
                Rule {rule.ruleId} on {chainInfo(rule.chainId)?.name ?? `chain ${rule.chainId}`}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
