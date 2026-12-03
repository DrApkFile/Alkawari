import type { Address, Hex } from "viem";
import { alertRuleCallData, decodeAlertRule, type RuleAbi } from "@alkawari/core";
import type { RuleInfo } from "./state.ts";

export interface ContractReader {
  readonly call: (chainId: number, to: Address, data: Hex) => Promise<Hex>;
}

export async function readRuleInfo(reader: ContractReader, abi: RuleAbi, chainId: number, executor: Address, ruleId: bigint): Promise<RuleInfo> {
  return decodeAlertRule(abi, await reader.call(chainId, executor, alertRuleCallData(abi, ruleId)));
}
