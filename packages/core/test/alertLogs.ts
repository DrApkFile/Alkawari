import { decodeFunctionData, encodeAbiParameters, encodeEventTopics, encodeFunctionData, encodeFunctionResult, type Abi, type AbiEvent, type Address, type Hex, type Log } from "viem";
import { ALERT_EVENTS_ABI, CALLBACK_ENTRY_ABI, GET_RULE_VIEW_ABI, PROXY_FAILURE_ABI } from "../src/index.ts";

export const ALERT_EXECUTOR: Address = "0x9cA7A8D95ccd2673e080Ba1b68D90C153b34b487";
export const ALERT_PROXY: Address = "0x476F44b11F5C942c58f4c8E3d0300E5710743585";
export const ALERT_KEY: Hex = `0x${"ab".repeat(32)}`;
export const ALERT_ORIGIN: Hex = `0x${"cd".repeat(32)}`;
const ZERO_KEY: Hex = `0x${"00".repeat(32)}`;

let sequence = 0;

function encode(address: Address, abi: Abi, eventName: string, args: Readonly<Record<string, unknown>>, blockNumber: bigint): Log {
  const event = abi.find((item): item is AbiEvent => item.type === "event" && item.name === eventName);
  if (event === undefined) throw new Error(`no event ${eventName}`);
  const indexed = event.inputs.filter((input) => input.indexed === true);
  const plain = event.inputs.filter((input) => input.indexed !== true);
  const topics = encodeEventTopics({ abi: [event], eventName, args: Object.fromEntries(indexed.map((input) => [input.name ?? "", args[input.name ?? ""]])) });
  sequence += 1;
  return {
    address, topics: topics as [Hex, ...Hex[]], data: encodeAbiParameters(plain, plain.map((input) => args[input.name ?? ""])), blockNumber,
    blockHash: `0x${"11".repeat(32)}`, logIndex: sequence, transactionHash: `0x${sequence.toString(16).padStart(64, "0")}`, transactionIndex: 0, removed: false,
  };
}

export function alertExecutorLog(eventName: string, args: Readonly<Record<string, unknown>>, blockNumber: bigint, executor: Address = ALERT_EXECUTOR): Log {
  return encode(executor, [...ALERT_EVENTS_ABI], eventName, args, blockNumber);
}

export function alertFailureLog(target: Address, payload: Hex, blockNumber: bigint, proxy: Address = ALERT_PROXY): Log {
  return encode(proxy, [...PROXY_FAILURE_ABI], "CallbackFailure", { target, payload }, blockNumber);
}

export function onWatchCall(ruleId: bigint, counterparty: Address): Hex {
  return encodeFunctionData({ abi: CALLBACK_ENTRY_ABI, functionName: "onWatch", args: [ALERT_EXECUTOR, ruleId, ALERT_KEY, counterparty, 7n, ALERT_ORIGIN] });
}

export function onTriggerCall(ruleId: bigint): Hex {
  return encodeFunctionData({ abi: CALLBACK_ENTRY_ABI, functionName: "onTrigger", args: [ALERT_EXECUTOR, ruleId, 5n, ALERT_KEY] });
}

export interface ViewFixture {
  readonly owner: Address;
  readonly triggerKind: number;
  readonly triggerContract: Address;
  readonly actionToken: Address;
  readonly recipient: Address;
}

export function ruleIdOfCall(data: Hex): bigint {
  return decodeFunctionData({ abi: GET_RULE_VIEW_ABI, data }).args[0];
}

export function ruleViewResult(rule: ViewFixture): Hex {
  return encodeFunctionResult({
    abi: GET_RULE_VIEW_ABI,
    functionName: "getRule",
    result: {
      ...rule, actionKind: 2, paused: false, cancelled: false, percentBps: 0, maxRuns: 0, expiresAt: 1_798_000_000n, runs: 0, dayIndex: 0n, amount: 0n, perRun: 0n, perDay: 0n, spentInDay: 0n,
      subscriptionKey: ZERO_KEY, triggerChainId: 84532n, minAmount: 0n, everySeconds: 0n, firstRunAt: 0n, createdAt: 1_795_000_000n,
    },
  });
}
