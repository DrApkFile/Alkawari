"use client";

import { useEffect, useRef, useState } from "react";
import { ActionKind } from "@alkawari/core";
import { formatEther, formatUnits } from "viem";
import { chainInfo, type Deployment } from "../../lib/chains.ts";
import { currentRuleBudget, ruleHealth } from "../../lib/ruleHealth.ts";
import { readRuleHealth, type RuleHealthRead } from "../../lib/ruleHealthLive.ts";
import { Panel } from "../ui/Panel.tsx";
import { PillButton } from "../ui/PillButton.tsx";
import { BAD, FACTS, H2, MUTED_SMALL, NOTICE, OK } from "../ui/styles.ts";
import { AllowanceFunding } from "./AllowanceFunding.tsx";
import { FeeFunding } from "./FeeFunding.tsx";

export function RuleHealth({ target, ruleId }: { readonly target: Deployment; readonly ruleId: bigint }) {
  const [read, setRead] = useState<RuleHealthRead | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const generation = useRef(0);
  useEffect(() => {
    generation.current += 1;
    const version = generation.current;
    setBusy(true);
    readRuleHealth(target, ruleId).then((result) => {
      if (version !== generation.current) return;
      setRead(result);
      setError(null);
    }, () => { if (version === generation.current) setError("Could not finish reading rule health. Any earlier values below are stale; do not treat them as current funding confirmation."); }).finally(() => { if (version === generation.current) setBusy(false); });
    return () => { generation.current += 1; };
  }, [target, ruleId, revision]);
  const budget = read === null ? null : currentRuleBudget(read.snapshot.rule, read.snapshot.now);
  const moneyRule = read !== null && read.snapshot.rule.actionKind !== ActionKind.NOTIFY;
  const amount = (value: bigint | null) => value === null || read?.token == null ? "—" : `${formatUnits(value, read.token.decimals)} ${read.token.symbol}`;
  const updated = () => { setRevision((value) => value + 1); };
  return (
    <Panel labelledBy="health-title">
      <h2 id="health-title" className={H2}>Rule health and funding</h2>
      {error !== null && <p className={NOTICE} role="status">{error}</p>}
      {read === null ? <p className={MUTED_SMALL}>{busy ? "Checking the rule, wallet and fee credit…" : "No current health data is available."}</p> : (
        <>
          <ul className="space-y-2 mb-4">
            {ruleHealth(read.snapshot.rule, read.snapshot.now, read.money).map((issue) => <li key={issue.title} className={issue.level === "ready" ? OK : NOTICE}><strong>{issue.title}.</strong> {issue.message}</li>)}
          </ul>
          {moneyRule && <dl className={FACTS}><dt>Owner&rsquo;s token balance</dt><dd>{amount(read.money.balance)}</dd><dt>Allowance to this executor</dt><dd>{amount(read.money.allowance)}</dd><dt>Spent by this rule today</dt><dd>{amount(budget?.spentToday ?? null)}</dd><dt>Daily budget remaining</dt><dd>{amount(budget?.remainingToday ?? null)}</dd></dl>}
          {moneyRule && <p className={`${MUTED_SMALL} my-3`}>Token allowance is shared by this owner&rsquo;s rules on this executor. Daily caps are enforced per rule; they are not a combined wallet spending ceiling.</p>}
          {moneyRule && error === null && <AllowanceFunding key={`${read.snapshot.rule.owner}:${read.snapshot.rule.perDay.toString()}:${read.snapshot.rule.expiresAt.toString()}`} target={target} health={read} onConfirmed={updated} />}
          {read.fees.map((fee) => {
            const chain = chainInfo(fee.chainId);
            const symbol = chain?.chain.nativeCurrency.symbol;
            const display = (value: bigint | null) => value === null || symbol === undefined ? "—" : `${formatEther(value)} ${symbol}`;
            return <section key={fee.chainId} className="mt-4"><h3 className="font-medium">{chain?.name}: shared service funding</h3><dl className={FACTS}><dt>Contract balance</dt><dd>{display(fee.balance)}</dd><dt>Prepaid fee credit</dt><dd>{display(fee.reserves)}</dd><dt>Outstanding debt</dt><dd className={fee.debt !== null && fee.debt > 0n ? BAD : ""}>{display(fee.debt)}</dd></dl>{fee.debt !== null && fee.debt > 0n && <p className={NOTICE}>Outstanding debt stops service even if the contract has a native-token balance. It must be settled before execution can continue.</p>}{fee.debt === null && <p className={NOTICE}>Fee debt was not read. Service readiness is unknown.</p>}{fee.debt === 0n && fee.balance === 0n && fee.reserves === 0n && <p className={NOTICE}>No service funds remain. The shared service needs funding before another execution can be paid for.</p>}</section>;
          })}
          {error === null && read.fees.map((fee) => <details key={`fund-${fee.chainId}`} className="mt-4"><summary className="cursor-pointer">Add fee credit on {chainInfo(fee.chainId)?.name}</summary><FeeFunding fee={fee} target={target} account={read.snapshot.rule.owner} onConfirmed={updated} /></details>)}
          <p className={`${MUTED_SMALL} mt-3`}>These service balances are shared across users. A direct transfer increases a contract&rsquo;s balance; a deposit through its service provider pays debt before adding prepaid credit. Funding the service does not retry a payment that was already refused.</p>
        </>
      )}
      <div className="mt-3 flex flex-wrap gap-3 items-center"><PillButton variant="secondary" disabled={busy} onClick={() => { setRevision((value) => value + 1); }}>{busy ? "Checking health…" : "Refresh funding checks"}</PillButton><a href="/status" className="text-sm underline">Check shared service status</a></div>
    </Panel>
  );
}
