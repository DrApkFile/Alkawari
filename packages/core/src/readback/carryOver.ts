import { ActionKind } from "../onchain.ts";
import { formatUnits } from "../render/format.ts";
import { SECONDS_PER_DAY } from "../solidity.ts";
import type { DisplayToken } from "../types.ts";

export interface OldRuleSpend {
  readonly actionKind: number;
  readonly perDay: bigint;
  readonly dayIndex: bigint;
  readonly spentInDay: bigint;
  readonly runs: number;
}

export interface NewRuleCaps {
  readonly actionKind: number;
  readonly perRun: bigint;
  readonly perDay: bigint;
  readonly maxRuns: number;
}

export interface CarryOverInput {
  readonly old: OldRuleSpend;
  readonly next: NewRuleCaps;
  readonly chainNow: bigint;
  readonly token: DisplayToken;
}

export type CapCarryOver =
  | { readonly kind: "within"; readonly spentToday: bigint; readonly runsMessage: string | null }
  | {
      readonly kind: "exceeds";
      readonly spentToday: bigint;
      readonly newAllowance: bigint;
      readonly total: bigint;
      readonly oldPerDay: bigint;
      readonly message: string;
      readonly runsMessage: string | null;
      readonly startTomorrowAt: bigint;
    };

export function utcDayIndex(timestamp: bigint): bigint {
  return timestamp / SECONDS_PER_DAY;
}

export function nextUtcMidnight(timestamp: bigint): bigint {
  return (utcDayIndex(timestamp) + 1n) * SECONDS_PER_DAY;
}

export function spentToday(old: OldRuleSpend, chainNow: bigint): bigint {
  if (old.actionKind === ActionKind.NOTIFY) return 0n;
  return old.dayIndex === utcDayIndex(chainNow) ? old.spentInDay : 0n;
}

export function newRuleAllowanceToday(next: NewRuleCaps): bigint {
  if (next.actionKind === ActionKind.NOTIFY) return 0n;
  if (next.maxRuns === 0) return next.perDay;
  const byRuns = next.perRun * BigInt(next.maxRuns);
  return byRuns < next.perDay ? byRuns : next.perDay;
}

function amount(value: bigint, token: DisplayToken): string {
  return `${formatUnits(value, token.decimals)} ${token.symbol}`;
}

function runsMessage(old: OldRuleSpend, next: NewRuleCaps): string | null {
  if (old.runs === 0 || next.maxRuns === 0) return null;
  const times = old.runs === 1 ? "once" : `${old.runs.toLocaleString("en-US")} times`;
  const limit = next.maxRuns === 1 ? "1 run" : `${next.maxRuns.toLocaleString("en-US")} runs`;
  return `The old rule has run ${times}. The new rule's run count starts at 0, so it allows ${limit} of its own.`;
}

export function capCarryOver(input: CarryOverInput): CapCarryOver {
  const { old, next, chainNow, token } = input;
  const spent = spentToday(old, chainNow);
  const allowance = newRuleAllowanceToday(next);
  const total = spent + allowance;
  const runs = runsMessage(old, next);
  if (spent === 0n || total <= old.perDay) return { kind: "within", spentToday: spent, runsMessage: runs };
  return {
    kind: "exceeds",
    spentToday: spent,
    newAllowance: allowance,
    total,
    oldPerDay: old.perDay,
    message: `${amount(spent, token)} already went out today under the old rule. The new rule's count starts at 0, so up to ${formatUnits(allowance, token.decimals)} more could go today (${formatUnits(total, token.decimals)} in total).`,
    runsMessage: runs,
    startTomorrowAt: nextUtcMidnight(chainNow),
  };
}
