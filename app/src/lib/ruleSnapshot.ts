import { GET_RULE_ABI, GET_RULE_VIEW_ABI, type ChainRule, type RuleAbi } from "@alkawari/core";
import { publicClient } from "./clients.ts";
import type { ActionTarget } from "./ruleActions.ts";

export interface RuleSnapshot {
  readonly rule: ChainRule;
  readonly now: bigint;
  readonly blockNumber: bigint;
}

export async function readRuleSnapshot(target: ActionTarget, abi: RuleAbi): Promise<RuleSnapshot> {
  const client = publicClient(target.chainId);
  const block = await client.getBlock({ blockTag: "latest" });
  const rule = await client.readContract({ address: target.executor, abi: abi === "v3" ? GET_RULE_VIEW_ABI : GET_RULE_ABI, functionName: "getRule", args: [target.ruleId], blockNumber: block.number });
  return { rule, now: block.timestamp, blockNumber: block.number };
}
