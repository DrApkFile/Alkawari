import { getAddress, isAddressEqual, parseAbi, type Address } from "viem";
import { TESTNET_REGISTRY } from "@alkawari/core";
import { GOALS_ABI, type GoalSettings } from "@alkawari/core/goals";
import { GOALS_PROFILE } from "@alkawari/planner";
import { publicClient } from "../clients.ts";
import { goalsDeployment } from "../goals/deployments.ts";
import type { GoalContextWire } from "../goals/api.ts";
import { livePlan } from "./liveDeps.ts";
import type { GoalsRouteDeps } from "./goalsRoute.ts";

const GUARDS = parseAbi(["function _SERVICE_PROVIDER() view returns (address)", "function _CALLBACK_SENDER() view returns (address)"]);

export async function liveGoalContext(network: GoalSettings["network"], owner: Address): Promise<GoalContextWire | null> {
  const chain = TESTNET_REGISTRY.chains.find((entry) => entry.network === network);
  if (chain === undefined) return null;
  const client = publicClient(chain.chainId);
  try {
    const block = await client.getBlock({ blockTag: "latest" });
    const target = goalsDeployment(chain.chainId);
    if (target === null) return { now: block.timestamp.toString(), deployment: null, policy: null };
    const args = { address: target.executor, blockNumber: block.number } as const;
    const [policy, token, proxy, engine] = await Promise.all([
      client.readContract({ ...args, abi: GOALS_ABI, functionName: "getWalletPolicy", args: [owner] }),
      client.readContract({ ...args, abi: GOALS_ABI, functionName: "actionToken" }),
      client.readContract({ ...args, abi: GUARDS, functionName: "_SERVICE_PROVIDER" }),
      client.readContract({ ...args, abi: GUARDS, functionName: "_CALLBACK_SENDER" }),
    ]);
    if (!isAddressEqual(token, target.token) || !isAddressEqual(proxy, target.callbackProxy) || !isAddressEqual(engine, target.engine)) return null;
    return { now: block.timestamp.toString(), deployment: { executor: target.executor, engine: target.engine }, policy: { perDay: policy.perDay.toString(), protectedBalance: policy.protectedBalance.toString(), version: policy.version.toString(), paused: policy.paused } };
  } catch {
    return null;
  }
}

export function liveGoalsDeps(): GoalsRouteDeps {
  return { plan: (input) => livePlan(input, { profile: GOALS_PROFILE, purpose: "app /api/goals/plan" }), context: (network, owner) => liveGoalContext(network, getAddress(owner)) };
}
