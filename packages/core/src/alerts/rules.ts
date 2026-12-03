import { decodeFunctionResult, encodeFunctionData, getAddress, type Hex } from "viem";
import type { RuleAbi } from "../deployments.ts";
import { GET_RULE_ABI, GET_RULE_VIEW_ABI } from "../readback/chainRule.ts";
import type { AlertRule } from "./messages.ts";

export function alertRuleCallData(abi: RuleAbi, ruleId: bigint): Hex {
  return abi === "v3"
    ? encodeFunctionData({ abi: GET_RULE_VIEW_ABI, functionName: "getRule", args: [ruleId] })
    : encodeFunctionData({ abi: GET_RULE_ABI, functionName: "getRule", args: [ruleId] });
}

export function decodeAlertRule(abi: RuleAbi, data: Hex): AlertRule {
  if (abi === "v3") {
    const view = decodeFunctionResult({ abi: GET_RULE_VIEW_ABI, functionName: "getRule", data });
    return { owner: getAddress(view.owner), triggerKind: view.triggerKind, actionToken: getAddress(view.actionToken), recipient: getAddress(view.recipient), triggerContract: getAddress(view.triggerContract) };
  }
  const rule = decodeFunctionResult({ abi: GET_RULE_ABI, functionName: "getRule", data });
  return { owner: getAddress(rule.owner), triggerKind: rule.triggerKind, actionToken: getAddress(rule.actionToken), recipient: getAddress(rule.recipient), triggerContract: null };
}

export function alertEventKey(chainId: number, txHash: string, logIndex: number): string {
  return `${chainId}:${txHash.toLowerCase()}:${logIndex}`;
}
