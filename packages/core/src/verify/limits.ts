import type { EnvironmentLimits } from "../limits.ts";
import type { Plan } from "../schema/plan.ts";
import { SECONDS_PER_DAY, UINT32_MAX, UINT64_MAX } from "../solidity.ts";
import type { LimitSource, VerifiedPlan } from "../types.ts";
import { parseBaseUnits, wholeTokens } from "./amounts.ts";
import { pass, refuse, type Checked } from "./result.ts";

export interface ResolvedLimits {
  readonly perRun: bigint;
  readonly perDay: bigint;
  readonly expiresAt: bigint;
  readonly maxRuns: number;
  readonly expiryDays: bigint;
  readonly source: VerifiedPlan["limitsSource"];
}

interface Cap {
  readonly value: bigint;
  readonly source: LimitSource;
}

function userCap(text: string, decimals: number, max: bigint, field: string): Checked<bigint> {
  const value = parseBaseUnits(text, decimals);
  if (value === null) return refuse("AMOUNT_INVALID", field);
  if (value === 0n) return refuse("LIMIT_INVALID", field);
  if (value > max) return refuse("LIMIT_ABOVE_MAX", field);
  return pass(value);
}

function moneyCaps(plan: Plan, decimals: number, limits: EnvironmentLimits): Checked<{ perRun: Cap; perDay: Cap }> {
  const max = wholeTokens(limits.PRODUCT_MAX_PER_DAY, decimals);
  let perDay: Cap = { value: wholeTokens(limits.DEFAULT_PER_DAY, decimals), source: "default" };
  if (plan.limits.perDay !== null) {
    const checked = userCap(plan.limits.perDay, decimals, max, "limits.perDay");
    if (!checked.ok) return checked;
    perDay = { value: checked.value, source: "user" };
  }
  const defaultPerRun = wholeTokens(limits.DEFAULT_PER_RUN, decimals);
  let perRun: Cap = { value: defaultPerRun < perDay.value ? defaultPerRun : perDay.value, source: "default" };
  if (plan.limits.perRun !== null) {
    const checked = userCap(plan.limits.perRun, decimals, max, "limits.perRun");
    if (!checked.ok) return checked;
    perRun = { value: checked.value, source: "user" };
  }
  if (perRun.value > perDay.value) return refuse("PER_RUN_ABOVE_PER_DAY", "limits.perRun");
  return pass({ perRun, perDay });
}

function notifyCaps(plan: Plan): Checked<{ perRun: Cap; perDay: Cap }> {
  for (const [field, text] of [["limits.perRun", plan.limits.perRun], ["limits.perDay", plan.limits.perDay]] as const) {
    if (text !== null && parseBaseUnits(text, 0) !== 0n) return refuse("LIMIT_INVALID", field);
  }
  const none: Cap = { value: 0n, source: "none" };
  return pass({ perRun: none, perDay: none });
}

interface Expiry extends Cap {
  readonly days: bigint;
}

function expiry(plan: Plan, now: bigint, limits: EnvironmentLimits): Checked<Expiry> {
  const isSchedule = plan.trigger.type === "schedule";
  const defaultDays = isSchedule && limits.MAX_SCHEDULE_EXPIRY_DAYS < limits.DEFAULT_EXPIRY_DAYS
    ? limits.MAX_SCHEDULE_EXPIRY_DAYS
    : limits.DEFAULT_EXPIRY_DAYS;
  const given = plan.limits.expiresInDays;
  const days = given === null ? defaultDays : BigInt(given);
  if (days <= 0n) return refuse("EXPIRY_INVALID", "limits.expiresInDays");
  if (isSchedule && days > limits.MAX_SCHEDULE_EXPIRY_DAYS) return refuse("LIMIT_ABOVE_MAX", "limits.expiresInDays");
  const expiresAt = now + days * SECONDS_PER_DAY;
  if (expiresAt > UINT64_MAX) return refuse("LIMIT_ABOVE_MAX", "limits.expiresInDays");
  return pass({ value: expiresAt, days, source: given === null ? "default" : "user" });
}

function maxRuns(plan: Plan): Checked<Cap> {
  const given = plan.limits.maxRuns;
  if (given === null) return pass({ value: 0n, source: "none" });
  if (given <= 0) return refuse("LIMIT_INVALID", "limits.maxRuns");
  if (BigInt(given) > UINT32_MAX) return refuse("LIMIT_ABOVE_MAX", "limits.maxRuns");
  return pass({ value: BigInt(given), source: "user" });
}

export function resolveLimits(
  plan: Plan,
  actionDecimals: number,
  now: bigint,
  limits: EnvironmentLimits,
): Checked<ResolvedLimits> {
  const caps = plan.action.type === "notify" ? notifyCaps(plan) : moneyCaps(plan, actionDecimals, limits);
  if (!caps.ok) return caps;
  if (plan.action.type === "send_fixed") {
    const amount = parseBaseUnits(plan.action.amount, actionDecimals);
    if (amount !== null && amount > caps.value.perRun.value) return refuse("PER_RUN_CAP", "action.amount");
  }
  const expires = expiry(plan, now, limits);
  if (!expires.ok) return expires;
  const runs = maxRuns(plan);
  if (!runs.ok) return runs;
  return pass({
    perRun: caps.value.perRun.value,
    perDay: caps.value.perDay.value,
    expiresAt: expires.value.value,
    maxRuns: Number(runs.value.value),
    expiryDays: expires.value.days,
    source: {
      perRun: caps.value.perRun.source,
      perDay: caps.value.perDay.source,
      expiry: expires.value.source,
      maxRuns: runs.value.source,
    },
  });
}
