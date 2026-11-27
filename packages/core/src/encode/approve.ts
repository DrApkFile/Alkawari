import { encodeFunctionData, erc20Abi, type Address, type Hex } from "viem";
import type { VerifiedPlan } from "../types.ts";

export interface ApproveCall {
  readonly chainId: number;
  readonly to: Address;
  readonly spender: Address;
  readonly amount: bigint;
  readonly data: Hex;
}

export function encodeApprove(plan: VerifiedPlan): ApproveCall | null {
  if (plan.approval.amount === 0n) return null;
  const data = encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [plan.executor, plan.approval.amount] });
  return { chainId: plan.actionChainId, to: plan.approval.token, spender: plan.executor, amount: plan.approval.amount, data };
}
