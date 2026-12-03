import { getAddress, type Address } from "viem";
import { GET_RULE_ABI, GET_RULE_VIEW_ABI, type RuleAbi } from "@alkawari/core";
import type { RuleInfo } from "./state.ts";

export interface ContractReader {
  readonly readRuleView: (chainId: number, executor: Address, ruleId: bigint) => Promise<{ readonly owner: Address; readonly triggerKind: number; readonly actionToken: Address; readonly recipient: Address; readonly triggerContract: Address }>;
  readonly readRule: (chainId: number, executor: Address, ruleId: bigint) => Promise<{ readonly owner: Address; readonly triggerKind: number; readonly actionToken: Address; readonly recipient: Address }>;
}

export const RULE_ABIS = { v2: GET_RULE_ABI, v3: GET_RULE_VIEW_ABI } as const;

export async function readRuleInfo(reader: ContractReader, abi: RuleAbi, chainId: number, executor: Address, ruleId: bigint): Promise<RuleInfo> {
  if (abi === "v3") {
    const view = await reader.readRuleView(chainId, executor, ruleId);
    return { owner: getAddress(view.owner), triggerKind: view.triggerKind, actionToken: getAddress(view.actionToken), recipient: getAddress(view.recipient), triggerContract: getAddress(view.triggerContract) };
  }
  const rule = await reader.readRule(chainId, executor, ruleId);
  return { owner: getAddress(rule.owner), triggerKind: rule.triggerKind, actionToken: getAddress(rule.actionToken), recipient: getAddress(rule.recipient), triggerContract: null };
}
