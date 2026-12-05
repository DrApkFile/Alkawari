"use client";

import { useState } from "react";
import { encodeFunctionData, formatUnits } from "viem";
import { GOALS_ABI, GOAL_LIMITS, goalAmount } from "@alkawari/core/goals";
import { TESTNET_LIMITS } from "@alkawari/core";
import type { GoalsDeployment } from "../../lib/goals/deployments.ts";
import type { GoalPlanRead } from "../../lib/goals/data.ts";
import { confirmsGoalAction, goalWalletScope } from "../../lib/goals/actions.ts";
import { WalletCallButton } from "../wallet/WalletCallButton.tsx";
import { Panel } from "../ui/Panel.tsx";
import { INPUT, H2, LABEL, MUTED_SMALL, NOTICE } from "../ui/styles.ts";

export function GoalPolicyControls({ target, data, changed }: { readonly target: GoalsDeployment; readonly data: GoalPlanRead; readonly changed: () => void }) {
  const policy = data.policy;
  const [perDay, setPerDay] = useState(policy === null ? "" : formatUnits(policy.perDay, GOAL_LIMITS.USDC_DECIMALS));
  const [reserve, setReserve] = useState(policy === null ? "" : formatUnits(policy.protectedBalance, GOAL_LIMITS.USDC_DECIMALS));
  const [paused, setPaused] = useState(policy?.paused ?? false);
  const [acknowledged, setAcknowledged] = useState<string | null>(null);
  if (policy === null) return <Panel label="Shared goals policy"><p className={NOTICE}>The shared policy was not read. Policy signing is unavailable until it can be checked.</p></Panel>;
  const budget = goalAmount(perDay);
  const floor = goalAmount(reserve);
  const maximum = TESTNET_LIMITS.PRODUCT_MAX_PER_DAY * 10n ** BigInt(GOAL_LIMITS.USDC_DECIMALS);
  const valid = budget !== null && floor !== null && budget > 0n && budget <= maximum && floor <= maximum * TESTNET_LIMITS.DEFAULT_EXPIRY_DAYS;
  const acknowledgement = JSON.stringify([perDay, reserve, paused, policy.version.toString()]);
  const same = budget === policy.perDay && floor === policy.protectedBalance && paused === policy.paused;
  const request = !valid || same || acknowledged !== acknowledgement ? null : { chainId: target.chainId, to: target.executor, data: encodeFunctionData({ abi: GOALS_ABI, functionName: "setWalletPolicy", args: [budget, floor, paused, policy.version] }) };
  const spent = policy.dayIndex === data.now / GOAL_LIMITS.SECONDS_PER_DAY ? policy.spentInDay : 0n;
  return <Panel labelledBy="goals-policy-title"><h2 id="goals-policy-title" className={H2}>Shared budget and protected balance</h2>
    <p className={MUTED_SMALL}>Current policy version {policy.version.toString()}: {formatUnits(policy.perDay, 6)} USDC per UTC day; keep {formatUnits(policy.protectedBalance, 6)} USDC. {policy.paused ? "All your goals plans on this executor are paused." : "The shared policy allows eligible payments."}</p>
    <div className="grid sm:grid-cols-2 gap-3 mt-3"><label className={LABEL}>Shared daily budget (USDC)<input className={`${INPUT} mt-1`} value={perDay} inputMode="decimal" onChange={(event) => { setPerDay(event.target.value); }} /></label><label className={LABEL}>Protected balance (USDC)<input className={`${INPUT} mt-1`} value={reserve} inputMode="decimal" onChange={(event) => { setReserve(event.target.value); }} /></label></div>
    <label className="flex gap-2 items-center mt-3 text-sm"><input type="checkbox" checked={paused} onChange={(event) => { setPaused(event.target.checked); }} />Pause every goals plan on this executor</label>
    {!valid && <p className={NOTICE}>Enter positive bounded daily spending and a nonnegative protected balance.</p>}
    {valid && <p className={`${MUTED_SMALL} mt-3`}>Review: set the shared daily cap to {formatUnits(budget, 6)} USDC and keep {formatUnits(floor, 6)} USDC after goals payments. {paused ? "Pause" : "Allow"} all your goals plans here. The {formatUnits(spent, 6)} USDC already spent today remains charged; this edit does not reset it.</p>}
    <label className="flex gap-2 items-start text-sm mt-3"><input type="checkbox" checked={acknowledged === acknowledgement} onChange={(event) => { setAcknowledged(event.target.checked ? acknowledgement : null); }} className="mt-1" /><span>I reviewed this change and understand it affects all my goals plans on this executor, excluding legacy promises and other wallet activity.</span></label>
    <WalletCallButton scope={`${goalWalletScope(target.chainId, target.executor, data.plan.owner)}:policy`} account={data.plan.owner} label="Update my shared goals policy" request={request} confirm={confirmsGoalAction} onConfirmed={changed} />
  </Panel>;
}
