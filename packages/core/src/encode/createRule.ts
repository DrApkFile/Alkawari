import { encodeFunctionData, type Address, type Hex } from "viem";
import type { RuleInput, VerifiedPlan } from "../types.ts";

export const RULE_INPUT_COMPONENTS = [
  { name: "triggerKind", type: "uint8" },
  { name: "triggerChainId", type: "uint256" },
  { name: "triggerToken", type: "address" },
  { name: "minAmount", type: "uint256" },
  { name: "everySeconds", type: "uint64" },
  { name: "actionKind", type: "uint8" },
  { name: "actionToken", type: "address" },
  { name: "recipient", type: "address" },
  { name: "amount", type: "uint256" },
  { name: "percentBps", type: "uint16" },
  { name: "perRun", type: "uint256" },
  { name: "perDay", type: "uint256" },
  { name: "expiresAt", type: "uint64" },
  { name: "maxRuns", type: "uint32" },
] as const;

export const CREATE_RULE_ABI = [
  {
    type: "function",
    name: "createRule",
    stateMutability: "nonpayable",
    inputs: [{ name: "input_", type: "tuple", components: RULE_INPUT_COMPONENTS }],
    outputs: [{ name: "ruleId_", type: "uint256" }],
  },
] as const;

export type RuleInputTuple = readonly [
  number, bigint, Address, bigint, bigint, number, Address, Address, bigint, number, bigint, bigint, bigint, number,
];

export interface CreateRuleCall {
  readonly chainId: number;
  readonly to: Address;
  readonly data: Hex;
  readonly tuple: RuleInputTuple;
}

export function ruleInputTuple(input: RuleInput): RuleInputTuple {
  return [
    input.triggerKind,
    input.triggerChainId,
    input.triggerToken,
    input.minAmount,
    input.everySeconds,
    input.actionKind,
    input.actionToken,
    input.recipient,
    input.amount,
    input.percentBps,
    input.perRun,
    input.perDay,
    input.expiresAt,
    input.maxRuns,
  ];
}

export function encodeCreateRule(plan: VerifiedPlan): CreateRuleCall {
  const input = plan.ruleInput;
  const data = encodeFunctionData({
    abi: CREATE_RULE_ABI,
    functionName: "createRule",
    args: [{ ...input }],
  });
  return { chainId: plan.actionChainId, to: plan.executor, data, tuple: ruleInputTuple(input) };
}
