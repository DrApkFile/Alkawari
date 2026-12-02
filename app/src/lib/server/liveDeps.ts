import { join } from "node:path";
import { createPublicClient, http } from "viem";
import { PLANNER_CODES, TESTNET_REGISTRY, type PlannerCode } from "@alkawari/core";
import { nodePlannerDeps, readPlannerConfig, runPlanner } from "@alkawari/planner";
import { chainInfo } from "../chains.ts";
import type { PlannerOutcome, PlanRouteDeps } from "./planRoute.ts";

export const APP_RECORD_DIRECTORY = ".planner-calls";
export const APP_PLANNER_PURPOSE = "app /api/plan";

function isPlannerCode(code: string): code is PlannerCode {
  return PLANNER_CODES.some((known) => known === code);
}

async function plan(input: Parameters<PlanRouteDeps["plan"]>[0]): Promise<PlannerOutcome> {
  const config = readPlannerConfig(process.env);
  if (!config.ok) return { ok: false, code: "PLANNER_NOT_CONFIGURED" };
  const result = await runPlanner(
    { input, config: config.config, purpose: APP_PLANNER_PURPOSE },
    nodePlannerDeps(join(process.cwd(), APP_RECORD_DIRECTORY), config.config.apiKey),
  );
  if (result.ok) return { ok: true, output: result.output };
  const code = result.error.code;
  if (!isPlannerCode(code)) throw new Error(`planner returned a non-planner code ${code}`);
  return { ok: false, code };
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
  return { plan, chainNow, registry: TESTNET_REGISTRY, firstChainId: first.chainId };
}
