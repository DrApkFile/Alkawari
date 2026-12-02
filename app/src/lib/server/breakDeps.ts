import { PLANNER_CODES, TESTNET_REGISTRY, type PlannerCode } from "@alkawari/core";
import { nodePlannerDeps, readPlannerConfig, runPlanner } from "@alkawari/planner";
import type { BreakPlannerOutcome, BreakRouteDeps } from "./breakRoute.ts";
import { chainNow } from "./liveDeps.ts";
import { BREAK_QUOTA, createQuota } from "./quota.ts";

export const BREAK_PLANNER_PURPOSE = "app /api/break (not stored)";

const quota = createQuota(BREAK_QUOTA);

function isPlannerCode(code: string): code is PlannerCode {
  return PLANNER_CODES.some((known) => known === code);
}

async function attempt(input: Parameters<BreakRouteDeps["attempt"]>[0]): Promise<BreakPlannerOutcome> {
  const config = readPlannerConfig(process.env);
  if (!config.ok) return { ok: false, code: "PLANNER_NOT_CONFIGURED" };
  const deps = { ...nodePlannerDeps("", config.config.apiKey), recorder: () => null };
  const result = await runPlanner({ input, config: config.config, purpose: BREAK_PLANNER_PURPOSE }, deps);
  if (!result.ok) {
    const code = result.error.code;
    if (!isPlannerCode(code)) throw new Error(`planner returned a non-planner code ${code}`);
    return { ok: false, code };
  }
  const record = result.record;
  return { ok: true, output: result.output, rawOutput: record.rawOutput, model: record.model, providerModel: record.providerModel, recordedAt: record.recordedAt };
}

export function breakDeps(): BreakRouteDeps {
  const first = TESTNET_REGISTRY.chains[0];
  if (first === undefined) throw new Error("testnet registry has no chains");
  return { attempt, quota, nowMs: () => Date.now(), chain: { chainNow, registry: TESTNET_REGISTRY, firstChainId: first.chainId } };
}
