"use client";

import { encodeFunctionData } from "viem";
import { GOALS_ABI } from "@alkawari/core/goals";
import type { GoalPlanRead } from "../../lib/goals/data.ts";
import type { GoalsDeployment } from "../../lib/goals/deployments.ts";
import { confirmsGoalAction, goalWalletScope } from "../../lib/goals/actions.ts";
import { WalletCallButton } from "../wallet/WalletCallButton.tsx";
import { Panel } from "../ui/Panel.tsx";
import { H2, MUTED_SMALL, NOTICE } from "../ui/styles.ts";
import { useGoalJournal } from "./useGoalJournal.ts";

export function GoalPlanControls({ target, id, data, changed }: { readonly target: GoalsDeployment; readonly id: bigint; readonly data: GoalPlanRead; readonly changed: () => void }) {
  const journal = useGoalJournal();
  const scope = `${goalWalletScope(target.chainId, target.executor, data.plan.owner)}:plan:${id.toString()}`;
  const pending = !journal.ok || journal.calls.some((call) => call.scope.startsWith(`${scope}:`));
  const live = !data.plan.cancelled && data.now < data.plan.terms.expiresAt;
  const pauseKind = data.plan.paused ? "resume" : "pause";
  const pause = !live || pending ? null : { chainId: target.chainId, to: target.executor, data: encodeFunctionData({ abi: GOALS_ABI, functionName: "setPlanPaused", args: [id, !data.plan.paused] }) };
  const cancel = data.plan.cancelled || pending ? null : { chainId: target.chainId, to: target.executor, data: encodeFunctionData({ abi: GOALS_ABI, functionName: "cancelPlan", args: [id] }) };
  return <Panel labelledBy="goal-manage-title"><h2 id="goal-manage-title" className={H2}>Manage this goals plan</h2><p className={MUTED_SMALL}>Pause or resume this plan without changing its targets or spending history. Cancellation is permanent. Pausing leaves the engine subscription open, so watching and refused callbacks can still cost fees.</p>
    {data.plan.completed && <p className={NOTICE}>Every lifetime target is funded. This plan is complete and its cancellation event closes engine watching when processed.</p>}
    <WalletCallButton key={pauseKind} scope={`${scope}:${pauseKind}`} account={data.plan.owner} label={data.plan.paused ? "Resume this goals plan" : "Pause this goals plan"} request={pause} confirm={confirmsGoalAction} onConfirmed={changed} />
    <WalletCallButton scope={`${scope}:cancel`} account={data.plan.owner} label="Cancel this goals plan" request={cancel} confirm={confirmsGoalAction} onConfirmed={changed} />
  </Panel>;
}
