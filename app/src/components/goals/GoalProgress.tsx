import { formatUnits } from "viem";
import { GOAL_LIMITS } from "@alkawari/core/goals";
import type { GoalPlanRead } from "../../lib/goals/data.ts";
import { Panel } from "../ui/Panel.tsx";
import { H2, MUTED_SMALL } from "../ui/styles.ts";

const amount = (value: bigint | null) => value === null ? "—" : `${formatUnits(value, GOAL_LIMITS.USDC_DECIMALS)} USDC`;
export function GoalProgress({ data }: { readonly data: GoalPlanRead }) {
  const { plan, policy, now } = data;
  const spent = policy === null ? null : policy.dayIndex === now / GOAL_LIMITS.SECONDS_PER_DAY ? policy.spentInDay : 0n;
  const remaining = policy === null || spent === null ? null : policy.perDay > spent ? policy.perDay - spent : 0n;
  return <Panel labelledBy="goal-progress-title"><h2 id="goal-progress-title" className={H2}>Bills first, then your goals</h2>
    <p className={MUTED_SMALL}>Read from block {data.block.toString()}. {amount(plan.totalPaid)} settled in {plan.runs.toString()} runs. Status: {plan.completed ? "Completed" : plan.cancelled ? "Cancelled" : now >= plan.terms.expiresAt ? "Expired" : plan.paused ? "Paused on executor" : "Enabled on executor"}.</p>
    <ol className="space-y-4 mt-4">{data.items.map((item, index) => {
      const recurring = item.intervalSeconds > 0n;
      const period = recurring ? (now - plan.createdAt) / item.intervalSeconds : 0n;
      const paid = recurring ? item.periodIndex === period ? item.paidInPeriod : 0n : item.totalPaid;
      return <li key={index} className="rounded-xl border border-slate-300/60 p-3"><strong className="wrap-anywhere">{index + 1}. {item.label}</strong><p>{amount(paid)} of {amount(item.target)} {recurring ? "in this bill period" : "lifetime target"}</p><progress className="w-full" aria-label={`${item.label} progress`} value={Number(paid > item.target ? item.target : paid)} max={Number(item.target)} /><p className={`${MUTED_SMALL} wrap-anywhere`}>Recipient: {item.recipient}</p>{recurring && <p className={MUTED_SMALL}>Every {(item.intervalSeconds / GOAL_LIMITS.SECONDS_PER_DAY).toString()} exact days from creation. Next period: {new Date(Number(plan.createdAt + (period + 1n) * item.intervalSeconds) * 1000).toISOString()}. Missed bills do not accumulate. Due bills must fit in full before lower priorities are funded.</p>}</li>;
    })}</ol>
    <dl className="grid grid-cols-2 gap-2 text-sm mt-4"><dt>Wallet balance</dt><dd>{amount(data.balance)}</dd><dt>Allowance shared by these plans</dt><dd>{amount(data.allowance)}</dd><dt>Shared spending today</dt><dd>{amount(spent)}</dd><dt>Shared budget remaining</dt><dd>{amount(remaining)}</dd><dt>Protected balance</dt><dd>{amount(policy?.protectedBalance ?? null)}</dd></dl>
    <p className={`${MUTED_SMALL} mt-3`}>This policy covers this wallet&rsquo;s goals plans on this executor and chain. Legacy promises, direct spending, other token approvals and other chains are outside it. {policy === null ? "Shared policy unavailable." : policy.paused ? "The shared goals policy is paused." : `Current shared policy version: ${policy.version.toString()}.`}</p>
  </Panel>;
}
