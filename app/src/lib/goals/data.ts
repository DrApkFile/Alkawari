import { erc20Abi, zeroAddress, type Address } from "viem";
import { GOALS_ABI, GOAL_LIMITS } from "@alkawari/core/goals";
import { publicClient } from "../clients.ts";
import { type GoalsDeployment } from "./deployments.ts";

export type GoalPlanRead = Awaited<ReturnType<typeof readGoalPlan>>;
export async function readGoalPlan(target: GoalsDeployment, id: bigint) {
  const client = publicClient(target.chainId);
  const block = await client.getBlock({ blockTag: "latest" });
  const args = { address: target.executor, blockNumber: block.number } as const;
  const [plan, items] = await Promise.all([client.readContract({ ...args, abi: GOALS_ABI, functionName: "getPlan", args: [id] }), client.readContract({ ...args, abi: GOALS_ABI, functionName: "getItems", args: [id] })]);
  if (plan.owner === zeroAddress) throw new Error("This goals plan is not readable yet");
  if (items.length < 1 || items.length > GOAL_LIMITS.MAX_ITEMS || items.some((item) => item.target === 0n)) throw new Error("The goals entries could not be validated");
  const [policy, balance, allowance] = await Promise.allSettled([client.readContract({ ...args, abi: GOALS_ABI, functionName: "getWalletPolicy", args: [plan.owner] }), client.readContract({ address: target.token, abi: erc20Abi, functionName: "balanceOf", args: [plan.owner], blockNumber: block.number }), client.readContract({ address: target.token, abi: erc20Abi, functionName: "allowance", args: [plan.owner, target.executor], blockNumber: block.number })]);
  return { plan, items, now: block.timestamp, block: block.number, policy: policy.status === "fulfilled" ? policy.value : null, balance: balance.status === "fulfilled" ? balance.value : null, allowance: allowance.status === "fulfilled" ? allowance.value : null };
}
export interface GoalListRow { readonly id: bigint; readonly target: GoalsDeployment; readonly labels: readonly string[]; readonly completed: boolean; readonly cancelled: boolean; readonly paused: boolean; readonly expired: boolean; readonly totalPaid: bigint }
export async function readGoalPage(target: GoalsDeployment, owner: Address, cursor: bigint | null): Promise<{ readonly next: bigint; readonly rows: readonly GoalListRow[] }> {
  const client = publicClient(target.chainId);
  const block = await client.getBlock({ blockTag: "latest" });
  let next = cursor ?? await client.readContract({ address: target.executor, abi: GOALS_ABI, functionName: "ruleCount", blockNumber: block.number });
  const rows: GoalListRow[] = [];
  for (let read = 0; next > 0n && read < 20; read += 1) {
    const plan = await client.readContract({ address: target.executor, abi: GOALS_ABI, functionName: "getPlan", args: [next], blockNumber: block.number });
    if (plan.owner.toLowerCase() === owner.toLowerCase()) {
      const items = await client.readContract({ address: target.executor, abi: GOALS_ABI, functionName: "getItems", args: [next], blockNumber: block.number });
      rows.push({ id: next, target, labels: items.map((item) => item.label), completed: plan.completed, cancelled: plan.cancelled, paused: plan.paused, expired: block.timestamp >= plan.terms.expiresAt, totalPaid: plan.totalPaid });
    }
    next -= 1n;
  }
  return { next, rows };
}
