import { encodeAbiParameters, keccak256, stringToBytes, type Address, type Hex } from "viem";

export const RULE_COMPONENTS = [
  { name: "owner", type: "address" },
  { name: "triggerKind", type: "uint8" },
  { name: "actionKind", type: "uint8" },
  { name: "paused", type: "bool" },
  { name: "cancelled", type: "bool" },
  { name: "percentBps", type: "uint16" },
  { name: "maxRuns", type: "uint32" },
  { name: "actionToken", type: "address" },
  { name: "expiresAt", type: "uint64" },
  { name: "runs", type: "uint32" },
  { name: "recipient", type: "address" },
  { name: "dayIndex", type: "uint64" },
  { name: "amount", type: "uint256" },
  { name: "perRun", type: "uint256" },
  { name: "perDay", type: "uint256" },
  { name: "spentInDay", type: "uint256" },
  { name: "subscriptionKey", type: "bytes32" },
] as const;

export const RULE_VIEW_COMPONENTS = [
  ...RULE_COMPONENTS,
  { name: "triggerChainId", type: "uint256" },
  { name: "triggerContract", type: "address" },
  { name: "minAmount", type: "uint256" },
  { name: "everySeconds", type: "uint64" },
  { name: "firstRunAt", type: "uint64" },
  { name: "createdAt", type: "uint64" },
] as const;

export const GET_RULE_VIEW_ABI = [
  {
    type: "function",
    name: "getRule",
    stateMutability: "view",
    inputs: [{ name: "ruleId_", type: "uint256" }],
    outputs: [{ name: "", type: "tuple", components: RULE_VIEW_COMPONENTS }],
  },
] as const;

export const GET_RULE_ABI = [
  {
    type: "function",
    name: "getRule",
    stateMutability: "view",
    inputs: [{ name: "ruleId_", type: "uint256" }],
    outputs: [{ name: "", type: "tuple", components: RULE_COMPONENTS }],
  },
] as const;

export interface ChainRule {
  readonly owner: Address;
  readonly triggerKind: number;
  readonly actionKind: number;
  readonly paused: boolean;
  readonly cancelled: boolean;
  readonly percentBps: number;
  readonly maxRuns: number;
  readonly actionToken: Address;
  readonly expiresAt: bigint;
  readonly runs: number;
  readonly recipient: Address;
  readonly dayIndex: bigint;
  readonly amount: bigint;
  readonly perRun: bigint;
  readonly perDay: bigint;
  readonly spentInDay: bigint;
  readonly subscriptionKey: Hex;
}

export interface ChainRuleView extends ChainRule {
  readonly triggerChainId: bigint;
  readonly triggerContract: Address;
  readonly minAmount: bigint;
  readonly everySeconds: bigint;
  readonly firstRunAt: bigint;
  readonly createdAt: bigint;
}

export interface CreatedLog {
  readonly owner: Address;
  readonly triggerKind: number;
  readonly triggerChainId: bigint;
  readonly triggerContract: Address;
  readonly minAmount: bigint;
  readonly everySeconds: bigint;
  readonly expiresAt: bigint;
}

export const SCHEDULE_SUBSCRIPTION_KEY: Hex = keccak256(stringToBytes("alkawari.schedule"));

export function tokenSubscriptionKey(triggerChainId: bigint, triggerToken: Address, owner: Address): Hex {
  return keccak256(
    encodeAbiParameters([{ type: "uint256" }, { type: "address" }, { type: "address" }], [triggerChainId, triggerToken, owner]),
  );
}

export function watchSubscriptionKey(triggerKind: number, triggerChainId: bigint, triggerContract: Address, owner: Address): Hex {
  return keccak256(
    encodeAbiParameters(
      [{ type: "uint8" }, { type: "uint256" }, { type: "address" }, { type: "address" }],
      [triggerKind, triggerChainId, triggerContract, owner],
    ),
  );
}

export function createdFromView(view: ChainRuleView): CreatedLog {
  return {
    owner: view.owner,
    triggerKind: view.triggerKind,
    triggerChainId: view.triggerChainId,
    triggerContract: view.triggerContract,
    minAmount: view.minAmount,
    everySeconds: view.everySeconds,
    expiresAt: view.expiresAt,
  };
}
