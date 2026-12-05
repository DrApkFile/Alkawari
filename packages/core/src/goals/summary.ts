import { summarySha256 } from "../readback/compare.ts";
import { TriggerKind } from "../onchain.ts";
import { formatEvery, formatUnits, formatUtc } from "../render/format.ts";
import { GOAL_LIMITS } from "./limits.ts";
import type { CheckedGoals, VerifiedGoals } from "./types.ts";

const money = (amount: bigint) => `${formatUnits(amount, GOAL_LIMITS.USDC_DECIMALS)} USDC`;

export function renderGoalsSummary(plan: VerifiedGoals): string {
  const terms = plan.terms;
  let trigger: string;
  if (terms.triggerKind === TriggerKind.TOKEN_RECEIVED) {
    const origin = plan.triggerChainName;
    if (origin === null) throw new Error("A payment goal summary needs its checked origin network");
    trigger = `When ${plan.owner} receives ${terms.minAmount === 0n ? "any positive amount of USDC" : `at least ${money(terms.minAmount)}`} on ${origin}`;
  } else trigger = `Starting after the first ${formatEvery(terms.everySeconds).replace(/^every /, "")}, then ${formatEvery(terms.everySeconds)}`;
  const lines = [`${trigger}, fund these entries in order on ${plan.chainName}:`];
  for (const [index, item] of plan.items.entries()) {
    const recipient = item.recipientSource.kind === "address_book" ? `${JSON.stringify(item.recipientSource.label)} (${item.recipient})` : item.recipient;
    lines.push(`${index + 1}. ${JSON.stringify(item.label)}: ${item.intervalSeconds === 0n ? `save up to ${money(item.target)} in total, stopping exactly at that target` : `pay ${money(item.target)} in full ${formatEvery(item.intervalSeconds)}, measured from creation; eligible in the first period`} to ${recipient}.`);
  }
  lines.push(`Allocate at most ${money(terms.perRun)} per trigger and ${money(terms.perDay)} per UTC day for this plan.${terms.triggerKind === TriggerKind.TOKEN_RECEIVED ? " Each allocation is also limited to the observed payment amount." : " Cron delivery can occur after the scheduled eligibility time."}`);
  lines.push(`All your goals plans on this executor share a ${money(terms.walletPerDay)} UTC-day budget. Keep at least ${money(terms.protectedBalance)} in your paying wallet after its payments. This protection applies to this executor only, on this chain; direct spending, other approvals and legacy promises are outside it.`);
  lines.push("A due bill that cannot be paid in full blocks lower-priority entries. Savings goals can receive partial payments. Missed bill periods are not caught up. Failed token transfers roll back the entire selected allocation; refused triggers are not automatically retried.");
  lines.push("Priority applies within this plan. Other goals plans can use the shared daily budget first; there is no global ordering across separate plans.");
  lines.push(`Stops on ${formatUtc(terms.expiresAt)}. A plan containing only savings goals closes when every target is funded. Funds remain in your wallet until payment. A cross-chain trigger spends existing funds on the action chain; it does not bridge money.`);
  lines.push(`Approve a total token allowance of up to ${money(plan.approval)} to this goals executor, shared by your plans. Per-plan caps, the shared cap and protected balance still apply. Token allowance does not expire by itself; you can revoke it separately.`);
  if (plan.deployment === null) lines.push("No goals deployment is configured. This is a checked draft; signing is unavailable.");
  else {
    lines.push(`Goals executor: ${plan.deployment.executor}. Shared-policy version: ${terms.expectedPolicyVersion?.toString() ?? "not read"}.`);
    lines.push(terms.expectedPolicyVersion === 0n ? "Creating this plan establishes the reviewed shared policy." : "Creating this plan preserves the existing shared policy and already charged spending.");
    if (plan.policyPaused === true) lines.push("The shared wallet policy is paused. This plan cannot pay until you separately resume that policy.");
  }
  lines.push("Network: testnet. Watching and callback fees are separate from USDC payment funds.");
  return lines.join("\n\n");
}

export function checkedGoals(plan: VerifiedGoals): CheckedGoals {
  const summary = renderGoalsSummary(plan);
  return { ok: true, plan, summary, summaryHash: summarySha256(summary) };
}
