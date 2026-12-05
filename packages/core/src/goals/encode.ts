import { encodeFunctionData, type Hex } from "viem";
import { GOALS_ABI } from "./abi.ts";
import type { CheckedGoals } from "./types.ts";

export function encodeGoals(checked: CheckedGoals): { readonly chainId: number; readonly to: Hex; readonly data: Hex } | null {
  const plan = checked.plan;
  if (plan.deployment === null || plan.terms.expectedPolicyVersion === null) return null;
  const terms = { ...plan.terms, expectedPolicyVersion: plan.terms.expectedPolicyVersion, summaryHash: checked.summaryHash };
  const items = plan.items.map(({ label, recipient, target, intervalSeconds }) => ({ label, recipient, target, intervalSeconds }));
  return { chainId: plan.chainId, to: plan.deployment.executor, data: encodeFunctionData({ abi: GOALS_ABI, functionName: "createPlan", args: [terms, items] }) };
}
