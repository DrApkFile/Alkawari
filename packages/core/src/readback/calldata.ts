import { decodeFunctionData, getAddress, type Hex } from "viem";
import { CREATE_RULE_ABI } from "../encode/createRule.ts";
import { isActionKind, isTriggerKind } from "../onchain.ts";
import type { RuleInput } from "../types.ts";

export function decodeCreateRuleCalldata(data: Hex): RuleInput | null {
  let args;
  try {
    args = decodeFunctionData({ abi: CREATE_RULE_ABI, data }).args;
  } catch {
    return null;
  }
  const input = args[0];
  if (!isTriggerKind(input.triggerKind) || !isActionKind(input.actionKind)) return null;
  return {
    ...input,
    triggerKind: input.triggerKind,
    actionKind: input.actionKind,
    triggerToken: getAddress(input.triggerToken),
    actionToken: getAddress(input.actionToken),
    recipient: getAddress(input.recipient),
  };
}
