import { decodeFunctionData, isAddressEqual, parseEventLogs, type TransactionReceipt } from "viem";
import { GOALS_ABI } from "@alkawari/core/goals";
import type { PendingWalletCall } from "../walletCallStore.ts";
import { EXECUTOR_EVENTS_ABI } from "../abi.ts";

export function confirmedGoalId(receipt: TransactionReceipt, call: PendingWalletCall): bigint | null {
  const decoded = decodeFunctionData({ abi: GOALS_ABI, data: call.data });
  if (decoded.functionName !== "createPlan") return null;
  const hash = decoded.args[0].summaryHash;
  const event = parseEventLogs({ abi: GOALS_ABI, eventName: "GoalPlanCreated", logs: receipt.logs, strict: true }).find((log) => isAddressEqual(log.address, call.to) && isAddressEqual(log.args.owner, call.account) && log.args.summaryHash === hash);
  return event?.args.planId ?? null;
}
export function confirmsGoalAction(receipt: TransactionReceipt, call: PendingWalletCall): boolean {
  const decoded = decodeFunctionData({ abi: GOALS_ABI, data: call.data });
  if (decoded.functionName === "createPlan") return confirmedGoalId(receipt, call) !== null;
  if (decoded.functionName === "setWalletPolicy") {
    const [perDay, reserve, paused, version] = decoded.args;
    return parseEventLogs({ abi: GOALS_ABI, eventName: "GoalPolicySet", logs: receipt.logs, strict: true }).some((log) => isAddressEqual(log.address, call.to) && isAddressEqual(log.args.owner, call.account) && log.args.perDay === perDay && log.args.protectedBalance === reserve && log.args.paused === paused && log.args.version === version + 1n);
  }
  if (decoded.functionName === "setPlanPaused") {
    const [id, paused] = decoded.args;
    return parseEventLogs({ abi: EXECUTOR_EVENTS_ABI, eventName: paused ? "RulePaused" : "RuleResumed", logs: receipt.logs, strict: true }).some((log) => isAddressEqual(log.address, call.to) && log.args.ruleId === id);
  }
  if (decoded.functionName === "cancelPlan") {
    const id = decoded.args[0];
    return parseEventLogs({ abi: EXECUTOR_EVENTS_ABI, eventName: "RuleCancelled", logs: receipt.logs, strict: true }).some((log) => isAddressEqual(log.address, call.to) && log.args.ruleId === id);
  }
  return false;
}
export const GOALS_CHANGED = "alkawari:goals-changed";
export function goalWalletScope(chainId: number, executor: string, owner: string): string {
  return `goals:${chainId}:${executor.toLowerCase()}:${owner.toLowerCase()}`;
}
