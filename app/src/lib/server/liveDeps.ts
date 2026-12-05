import { join } from "node:path";
import { createPublicClient, http } from "viem";
import { PLANNER_CODES, TESTNET_REGISTRY, type PlannerCode } from "@alkawari/core";
import { nodePlannerDeps, readPlannerConfig, runPlanner, type PlannerProfile } from "@alkawari/planner";
import { chainInfo } from "../chains.ts";
import { NOT_RECORDED_NO_CALL } from "../planApi.ts";
import { guardedRecorder, readRecording } from "./recording.ts";
import { observeGroq } from "./status/groqSeen.ts";
import type { PlannerOutcome, PlanRouteDeps } from "./planRoute.ts";

export const APP_RECORD_DIRECTORY = ".planner-calls";
export const APP_PLANNER_PURPOSE = "app /api/plan";

function isPlannerCode(code: string): code is PlannerCode {
  return PLANNER_CODES.some((known) => known === code);
}

export async function livePlan(input: Parameters<PlanRouteDeps["plan"]>[0], options?: { readonly profile: PlannerProfile; readonly purpose: string }): Promise<PlannerOutcome> {
  const recording = readRecording(process.env);
  if (!recording.ok) return { ok: false, code: "RECORDING_MISCONFIGURED", record: { status: "not_recorded", reason: NOT_RECORDED_NO_CALL } };
  const config = readPlannerConfig(process.env);
  if (!config.ok) return { ok: false, code: "PLANNER_NOT_CONFIGURED", record: { status: "not_recorded", reason: NOT_RECORDED_NO_CALL } };
  const deps = nodePlannerDeps(join(process.cwd(), APP_RECORD_DIRECTORY), config.config.apiKey);
  const guarded = guardedRecorder(recording.on, deps.recorder);
  const result = await runPlanner({ input, config: config.config, purpose: options?.purpose ?? APP_PLANNER_PURPOSE, ...(options === undefined ? {} : { profile: options.profile }) }, { ...deps, fetch: observeGroq(deps.fetch, Date.now), recorder: guarded.recorder });
  if (result.ok) return { ok: true, output: result.output, record: guarded.status() };
  const code = result.error.code;
  if (!isPlannerCode(code)) throw new Error(`planner returned a non-planner code ${code}`);
  return { ok: false, code, record: guarded.status() };
}

export async function chainNow(chainId: number): Promise<bigint | null> {
  const found = chainInfo(chainId);
  if (found === null) return null;
  try {
    const client = createPublicClient({ chain: found.chain, transport: http(found.rpcUrl) });
    const block = await client.getBlock({ blockTag: "latest" });
    return block.timestamp;
  } catch {
    return null;
  }
}

export function liveDeps(): PlanRouteDeps {
  const first = TESTNET_REGISTRY.chains[0];
  if (first === undefined) throw new Error("testnet registry has no chains");
  return { plan: livePlan, chainNow, registry: TESTNET_REGISTRY, firstChainId: first.chainId };
}
