import { decodeFunctionData, erc20Abi, isAddressEqual } from "viem";
import type { VerifiedResponse } from "./planApi.ts";

export type BudgetCheck = { readonly ok: true } | { readonly ok: false; readonly message: string };

export function approveMatchesBudget(plan: VerifiedResponse): BudgetCheck {
  if (plan.approve === null || plan.approval === null) {
    return plan.approve === null && plan.approval === null ? { ok: true } : { ok: false, message: "The approval and the budget in the summary disagree." };
  }
  try {
    const call = decodeFunctionData({ abi: erc20Abi, data: plan.approve.data });
    if (call.functionName !== "approve") return { ok: false, message: "The approval transaction is not an approve call." };
    const [spender, amount] = call.args;
    if (!isAddressEqual(spender, plan.executor)) return { ok: false, message: "The approval is not for the Alkawari executor." };
    if (!isAddressEqual(plan.approve.to, plan.approval.token)) return { ok: false, message: "The approval is for a different token." };
    if (amount !== BigInt(plan.approval.amount)) return { ok: false, message: "The approval amount differs from the summary's budget." };
    if (plan.approve.chainId !== plan.actionChainId || plan.createRule.chainId !== plan.actionChainId) return { ok: false, message: "A transaction targets a different chain from the plan." };
    return { ok: true };
  } catch {
    return { ok: false, message: "The approval transaction could not be read." };
  }
}
