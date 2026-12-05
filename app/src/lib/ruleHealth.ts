import { ActionKind } from "@alkawari/core";
import type { ChainRule } from "@alkawari/core";

export const UTC_DAY_SECONDS = 86_400n;
export type HealthLevel = "ready" | "attention" | "stopped" | "unknown";
export interface HealthIssue { readonly level: HealthLevel; readonly title: string; readonly message: string }
export interface MoneyState { readonly balance: bigint | null; readonly allowance: bigint | null }
export interface RuleBudget { readonly spentToday: bigint; readonly remainingToday: bigint }

export function currentRuleBudget(rule: ChainRule, now: bigint): RuleBudget {
  const spentToday = rule.dayIndex === now / UTC_DAY_SECONDS ? rule.spentInDay : 0n;
  return { spentToday, remainingToday: rule.perDay > spentToday ? rule.perDay - spentToday : 0n };
}

export function ruleHealth(rule: ChainRule, now: bigint, money: MoneyState): readonly HealthIssue[] {
  if (rule.cancelled) return [{ level: "stopped", title: "Cancelled", message: "This promise cannot run again." }];
  if (now >= rule.expiresAt) return [{ level: "stopped", title: "Expired", message: "Create a new promise with a later expiry to continue." }];
  if (rule.maxRuns !== 0 && rule.runs >= rule.maxRuns) return [{ level: "stopped", title: "Run limit reached", message: "This promise has completed its allowed runs." }];
  if (rule.paused) return [{ level: "stopped", title: "Paused", message: "Resume this promise to allow its next eligible trigger. Earlier refused triggers are not replayed." }];
  if (rule.actionKind === ActionKind.NOTIFY) return [{ level: "ready", title: "Alert-only rule", message: "This rule requires no token allowance and never moves money. Watching and callback fees still apply." }];
  const issues: HealthIssue[] = [];
  const budget = currentRuleBudget(rule, now);
  const minimum = rule.actionKind === ActionKind.SEND_FIXED ? rule.amount : 1n;
  if (budget.remainingToday < minimum) issues.push({ level: "attention", title: "Daily cap reached", message: "Payments are refused until the next UTC day. Missed payments are not automatically retried." });
  if (money.balance === null) issues.push({ level: "unknown", title: "Token balance not read", message: "The network could not confirm whether the wallet can fund its next payment." });
  else if (money.balance < minimum) issues.push({ level: "attention", title: "Wallet needs funds", message: "Add the action token to the owner's wallet on this rule's network, then wait for a new eligible trigger." });
  if (money.allowance === null) issues.push({ level: "unknown", title: "Allowance not read", message: "The network could not confirm the owner's token permission." });
  else if (money.allowance < minimum) issues.push({ level: "attention", title: "Token permission needs attention", message: "The executor cannot pull the next payment with the current allowance. Review a bounded approval before granting more." });
  if (issues.length === 0) issues.push({ level: "ready", title: "Wallet funding checked", message: rule.actionKind === ActionKind.SEND_PERCENT ? "Balance, allowance and daily budget are nonzero. The next payment's amount still depends on its trigger and must fit every cap." : "The wallet's current balance, allowance and daily budget cover the configured fixed payment. Execution still depends on an eligible trigger and funded services." });
  return issues;
}
