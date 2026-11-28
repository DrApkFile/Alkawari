import { TriggerKind, type AddressBookEntry, type VerifiedPlan } from "@alkawari/core";
import type { Check } from "./oracle.ts";
import { executionChecks, planChecks } from "./oracleChecks.ts";
import { FORK_PAYER, type ForkPool } from "./forkPool.ts";
import { runPlanOnForks, type ForkRun, type SyntheticTrigger } from "./forkRun.ts";
import { usdcUnits, type OracleSpecV2 } from "./oracleSpec.ts";

export interface ForkCheckResult {
  readonly pass: boolean;
  readonly planChecks: readonly Check[];
  readonly executionChecks: readonly Check[];
  readonly chain: ForkRun | null;
  readonly failure: string | null;
}

function synthetic(spec: OracleSpecV2): SyntheticTrigger {
  return spec.syntheticTrigger.kind === "schedule" ? { kind: "schedule" } : { kind: "payment", amount: usdcUnits(spec.syntheticTrigger.amount) };
}

async function forkRun(pool: ForkPool, plan: VerifiedPlan, spec: OracleSpecV2): Promise<ForkRun> {
  const action = await pool.side(plan.actionChainId);
  const crossChain = plan.ruleInput.triggerKind === TriggerKind.TOKEN_RECEIVED && Number(plan.ruleInput.triggerChainId) !== plan.actionChainId;
  const trigger = crossChain ? await pool.side(Number(plan.ruleInput.triggerChainId)) : null;
  return pool.isolated(() => runPlanOnForks({ payer: FORK_PAYER, action, trigger }, plan, synthetic(spec)));
}

export async function forkCheck(pool: ForkPool, plan: VerifiedPlan, summary: string, spec: OracleSpecV2, book: readonly AddressBookEntry[]): Promise<ForkCheckResult> {
  const plans = planChecks(plan, summary, spec, book);
  try {
    const chain = await forkRun(pool, plan, spec);
    const execution = executionChecks(chain, plan, spec);
    return { pass: [...plans, ...execution].every((entry) => entry.pass), planChecks: plans, executionChecks: execution, chain, failure: null };
  } catch (error: unknown) {
    return { pass: false, planChecks: plans, executionChecks: [], chain: null, failure: error instanceof Error ? error.message : String(error) };
  }
}
