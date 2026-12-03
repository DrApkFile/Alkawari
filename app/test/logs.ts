import { encodeAbiParameters, encodeEventTopics, encodeFunctionData, type Abi, type AbiEvent, type Address, type Hex, type Log } from "viem";
import { ENGINE_EVENTS_ABI, EXECUTOR_EVENTS_ABI, ON_TRIGGER_ABI, PROXY_EVENTS_ABI } from "../src/lib/abi.ts";

export const EXECUTOR: Address = "0x697ee576c5909c06Cf2326924d31a8b0a2273750";
export const PROXY: Address = "0x476F44b11F5C942c58f4c8E3d0300E5710743585";
export const ENGINE: Address = "0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372";
export const OWNER: Address = "0x2B40C3271B664f096D888569577dA82bFF6Cf234";
export const KEY: Hex = `0x${"ab".repeat(32)}`;

const ALL = [...EXECUTOR_EVENTS_ABI, ...ENGINE_EVENTS_ABI, ...PROXY_EVENTS_ABI] as const;

let sequence = 0;

export function makeLog(address: Address, eventName: string, args: Readonly<Record<string, unknown>>, blockNumber: bigint): Log {
  const event = ALL.find((item): item is AbiEvent & (typeof ALL)[number] => item.name === eventName);
  if (event === undefined) throw new Error(`no event ${eventName}`);
  const abi: Abi = [event];
  const topics = encodeEventTopics({ abi, eventName, args: Object.fromEntries(event.inputs.filter((input) => input.indexed === true).map((input) => [input.name ?? "", args[input.name ?? ""]])) });
  const data = encodeAbiParameters(event.inputs.filter((input) => input.indexed !== true), event.inputs.filter((input) => input.indexed !== true).map((input) => args[input.name ?? ""]));
  sequence += 1;
  return {
    address,
    topics: topics as [Hex, ...Hex[]],
    data,
    blockNumber,
    blockHash: `0x${"11".repeat(32)}`,
    logIndex: sequence,
    transactionHash: `0x${sequence.toString(16).padStart(64, "0")}`,
    transactionIndex: 0,
    removed: false,
  };
}

export function created(ruleId: bigint, blockNumber: bigint, expiresAt: bigint): Log {
  return makeLog(EXECUTOR, "RuleCreated", {
    ruleId, owner: OWNER, triggerKind: 1, triggerChainId: 84532n, triggerContract: EXECUTOR, topic1: 0n, topic2: 0n, minAmount: 0n, everySeconds: 0n, firstRunAt: 0n, expiresAt,
  }, blockNumber);
}

export function onTriggerPayload(ruleId: bigint): Hex {
  return encodeFunctionData({ abi: ON_TRIGGER_ABI, functionName: "onTrigger", args: [ENGINE, ruleId, 500_000n, KEY] });
}

export function onWatchPayload(ruleId: bigint): Hex {
  return encodeFunctionData({ abi: ON_TRIGGER_ABI, functionName: "onWatch", args: [ENGINE, ruleId, KEY, OWNER, 42n, KEY] });
}
