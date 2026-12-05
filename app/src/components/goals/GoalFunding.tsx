"use client";

import { useEffect, useState } from "react";
import { formatEther } from "viem";
import { goalAmount, GOAL_LIMITS } from "@alkawari/core/goals";
import type { GoalPlanRead } from "../../lib/goals/data.ts";
import type { GoalsDeployment } from "../../lib/goals/deployments.ts";
import { goalWalletScope } from "../../lib/goals/actions.ts";
import { allowanceCall, confirmsAllowance } from "../../lib/funding.ts";
import { readFeeCredit, type FeeCredit } from "../../lib/ruleHealthLive.ts";
import { chainInfo, LASNA_CHAIN_ID } from "../../lib/chains.ts";
import { FeeFunding } from "../rule/FeeFunding.tsx";
import { WalletCallButton } from "../wallet/WalletCallButton.tsx";
import { Panel } from "../ui/Panel.tsx";
import { INPUT, H2, LABEL, MUTED_SMALL, NOTICE } from "../ui/styles.ts";

export function GoalFunding({ target, data, changed }: { readonly target: GoalsDeployment; readonly data: GoalPlanRead; readonly changed: () => void }) {
  const [input, setInput] = useState("");
  const [accepted, setAccepted] = useState<string | null>(null);
  const [fees, setFees] = useState<readonly FeeCredit[]>([]);
  const [error, setError] = useState(false);
  const amount = goalAmount(input);
  const days = data.now >= data.plan.terms.expiresAt ? 0n : (data.plan.terms.expiresAt - data.now + GOAL_LIMITS.SECONDS_PER_DAY - 1n) / GOAL_LIMITS.SECONDS_PER_DAY;
  const maximum = data.policy === null ? null : data.policy.perDay * days;
  const valid = amount !== null && maximum !== null && amount <= maximum;
  const request = valid && accepted === input ? allowanceCall(target.chainId, target.token, target.executor, amount) : null;
  useEffect(() => {
    let active = true;
    void Promise.all([readFeeCredit(target.chainId, target.executor), readFeeCredit(LASNA_CHAIN_ID, target.engine)]).then((result) => { if (active) { setFees(result); setError(false); } }, () => { if (active) setError(true); });
    return () => { active = false; };
  }, [target, data.block]);
  return <Panel labelledBy="goal-funding-title"><h2 id="goal-funding-title" className={H2}>Allowance and shared service fees</h2>
    <p className={MUTED_SMALL}>Set the total allowance to this executor, including your other goals plans here. This replaces the allowance; it does not add to it. Zero revokes it. Token allowance does not expire automatically, and funding does not retry old refused callbacks.</p>
    <label className={`${LABEL} block mt-3`}>Total USDC allowance<input className={`${INPUT} mt-1`} inputMode="decimal" value={input} onChange={(event) => { setInput(event.target.value); }} /></label>
    {input !== "" && !valid && <p className={NOTICE}>Enter zero to revoke, or an amount within the current shared daily budget multiplied by this plan&rsquo;s remaining days. A missing policy read blocks approval.</p>}
    <label className="flex gap-2 text-sm mt-3"><input type="checkbox" checked={accepted === input} onChange={(event) => { setAccepted(event.target.checked ? input : null); }} />I reviewed this total shared allowance.</label>
    <WalletCallButton scope={`${goalWalletScope(target.chainId, target.executor, data.plan.owner)}:approve`} account={data.plan.owner} label="Set total goals allowance" request={request} confirm={confirmsAllowance} onConfirmed={changed} />
    {error && <p className={NOTICE}>Fee checks failed. Service readiness is unknown.</p>}
    {fees.map((fee) => {
      const network = chainInfo(fee.chainId);
      const display = (value: bigint | null) => value === null ? "—" : `${formatEther(value)} ${network?.chain.nativeCurrency.symbol ?? ""}`;
      return <details key={fee.chainId} className="mt-4"><summary>{network?.name}: service credit</summary><p className={MUTED_SMALL}>Balance: {display(fee.balance)}. Prepaid credit: {display(fee.reserves)}. Debt: {display(fee.debt)}.</p>{fee.debt === null ? <p className={NOTICE}>Debt unread: readiness unknown.</p> : fee.debt > 0n ? <p className={NOTICE}>Debt stops service until settled, even with a positive contract balance.</p> : null}<FeeFunding target={target} fee={fee} account={data.plan.owner} onConfirmed={changed} /></details>;
    })}
  </Panel>;
}
