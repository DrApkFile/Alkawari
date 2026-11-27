import type { Plan } from "../schema/plan.ts";
import { SHARED_LIMITS } from "../limits.ts";
import { parseBaseUnits } from "./amounts.ts";
import type { ResolvedChains } from "./chains.ts";
import { pass, refuse, type Checked } from "./result.ts";

export interface ResolvedAmounts {
  readonly minAmount: bigint;
  readonly amount: bigint;
  readonly percentBps: number;
}

function positive(text: string, decimals: number, field: string): Checked<bigint> {
  const value = parseBaseUnits(text, decimals);
  return value === null || value === 0n ? refuse("AMOUNT_INVALID", field) : pass(value);
}

export function checkCompatibility(plan: Plan, chains: ResolvedChains): Checked<null> {
  if (plan.action.type !== "send_percent") return pass(null);
  if (chains.trigger === null) return refuse("INCOMPATIBLE_BLOCKS", "action.type");
  if (chains.actionToken === null || chains.trigger.pairing.actionToken !== chains.actionToken.address) {
    return refuse("INCOMPATIBLE_BLOCKS", "action.token");
  }
  return pass(null);
}

export function resolveAmounts(plan: Plan, chains: ResolvedChains): Checked<ResolvedAmounts> {
  let minAmount = 0n;
  if (plan.trigger.type === "token_received" && plan.trigger.minAmount !== null && chains.trigger !== null) {
    const checked = positive(plan.trigger.minAmount, chains.trigger.token.decimals, "trigger.minAmount");
    if (!checked.ok) return checked;
    minAmount = checked.value;
  }
  if (plan.action.type === "send_fixed" && chains.actionToken !== null) {
    const checked = positive(plan.action.amount, chains.actionToken.decimals, "action.amount");
    if (!checked.ok) return checked;
    return pass({ minAmount, amount: checked.value, percentBps: 0 });
  }
  if (plan.action.type === "send_percent") {
    const bps = plan.action.percentBps;
    if (bps < 1 || BigInt(bps) > SHARED_LIMITS.BPS_DENOMINATOR) return refuse("PERCENT_INVALID", "action.percentBps");
    return pass({ minAmount, amount: 0n, percentBps: bps });
  }
  return pass({ minAmount, amount: 0n, percentBps: 0 });
}
