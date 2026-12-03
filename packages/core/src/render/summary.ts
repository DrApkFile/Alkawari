import { ActionKind, TriggerKind } from "../onchain.ts";
import type { DisplayToken, LimitSource, RecipientSource, VerifiedPlan } from "../types.ts";
import { formatEvery, formatInterval, formatPercent, formatUnits, formatUtc } from "./format.ts";
import { AFTER_THE_FACT, ALERT_DELIVERY, isWatchPlan, watchActionSentence, watchContractWarning, watchTriggerSentence } from "./watch.ts";

function amountText(value: bigint, token: DisplayToken): string {
  return `${formatUnits(value, token.decimals)} ${token.symbol}`;
}

function defaultTag(source: LimitSource): string {
  return source === "default" ? " (default limit)" : "";
}

function recipientText(address: string, source: RecipientSource, owner: string): string {
  switch (source.kind) {
    case "self":
      return `yourself (${owner})`;
    case "address_book":
      return `"${source.label}" from your address book (${address})`;
    case "user_text":
      return `${address} (a new address you typed)`;
    case "none":
      return "nobody";
  }
}

function requireToken(token: DisplayToken | null, role: string): DisplayToken {
  if (token === null) throw new Error(`renderSummary: plan has no ${role} token`);
  return token;
}

function triggerSentence(plan: VerifiedPlan): string {
  const input = plan.ruleInput;
  if (isWatchPlan(plan)) return watchTriggerSentence(plan);
  if (input.triggerKind === TriggerKind.SCHEDULE) {
    const every = formatEvery(input.everySeconds);
    const first = formatInterval(input.everySeconds);
    return `${every.charAt(0).toUpperCase()}${every.slice(1)}, starting ${first} after you create the rule,`;
  }
  const token = requireToken(plan.display.triggerToken, "trigger");
  const chain = plan.display.triggerChainName ?? "";
  const received = input.minAmount === 0n
    ? `any amount of ${token.symbol}`
    : `at least ${amountText(input.minAmount, token)}`;
  return `When you (${plan.owner}) receive ${received} on ${chain},`;
}

function actionSentence(plan: VerifiedPlan): string {
  const input = plan.ruleInput;
  const chain = plan.display.actionChainName;
  if (isWatchPlan(plan)) return watchActionSentence();
  if (input.actionKind === ActionKind.NOTIFY) return `record an alert on ${chain} ${ALERT_DELIVERY}. No funds move.`;
  const token = requireToken(plan.display.actionToken, "action");
  const to = recipientText(input.recipient, plan.recipientSource, plan.owner);
  if (input.actionKind === ActionKind.SEND_PERCENT) {
    return `send ${formatPercent(input.percentBps)} of that payment, rounded down, in ${token.symbol} on ${chain} to ${to}.`;
  }
  return `send ${amountText(input.amount, token)} on ${chain} to ${to}.`;
}

function capsSentence(plan: VerifiedPlan): string | null {
  const input = plan.ruleInput;
  if (input.actionKind === ActionKind.NOTIFY) return null;
  const token = requireToken(plan.display.actionToken, "action");
  const perRun = `${amountText(input.perRun, token)} per run${defaultTag(plan.limitsSource.perRun)}`;
  const perDay = `${amountText(input.perDay, token)} per UTC day${defaultTag(plan.limitsSource.perDay)}`;
  return `At most ${perRun} and ${perDay}.`;
}

function approvalSentence(plan: VerifiedPlan): string | null {
  const input = plan.ruleInput;
  if (isWatchPlan(plan)) return null;
  if (input.actionKind === ActionKind.NOTIFY) return "You sign no token approval: this rule moves no funds.";
  const token = requireToken(plan.display.actionToken, "action");
  const { amount, days } = plan.approval;
  const span = days === 1n ? "1 day" : `${days.toString()} days`;
  return `Before creating it, you approve the Alkawari executor on ${plan.display.actionChainName} to take up to ${amountText(amount, token)} from your wallet (${amountText(plan.approval.perDay, token)} per day × ${span}). The caps above still apply to every run.`;
}

function endSentence(plan: VerifiedPlan): string {
  const input = plan.ruleInput;
  const expiry = `${formatUtc(input.expiresAt)}${plan.limitsSource.expiry === "default" ? " (default)" : ""}`;
  if (input.maxRuns === 0) return `Stops on ${expiry}. No limit on the number of runs before then.`;
  const runs = input.maxRuns === 1 ? "1 run" : `${input.maxRuns.toLocaleString("en-US")} runs`;
  return `Stops on ${expiry} or after ${runs}, whichever comes first.`;
}

function newAddressWarning(plan: VerifiedPlan): string | null {
  if (plan.recipientSource.kind !== "user_text") return null;
  return `NEW ADDRESS: ${plan.ruleInput.recipient} is not in your address book. Alkawari only checked that you typed it; check every character before you approve, because funds sent to it can't be recovered.`;
}

export function renderSummary(plan: VerifiedPlan): string {
  const lines = [
    `${triggerSentence(plan)} ${actionSentence(plan)}`,
    newAddressWarning(plan),
    watchContractWarning(plan),
    isWatchPlan(plan) ? AFTER_THE_FACT : null,
    capsSentence(plan),
    endSentence(plan),
    approvalSentence(plan),
    `Network: ${plan.environment}. You can pause or delete the rule at any time.`,
  ];
  return lines.filter((line): line is string => line !== null).join("\n");
}
