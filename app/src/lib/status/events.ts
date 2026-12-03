import { decodeEventLog, decodeFunctionData, isAddressEqual, type Address, type Hex, type Log } from "viem";
import { ENGINE_EVENTS_ABI, EXECUTOR_EVENTS_ABI, ON_TRIGGER_ABI, PROXY_EVENTS_ABI } from "../abi.ts";

export interface EventPlace {
  readonly chainId: number;
  readonly blockNumber: bigint;
  readonly logIndex: number;
  readonly txHash: Hex;
}

export type EventBody =
  | { readonly name: "RuleCreated"; readonly owner: Address; readonly triggerKind: number; readonly triggerChainId: bigint; readonly triggerContract: Address; readonly minAmount: bigint; readonly everySeconds: bigint; readonly firstRunAt: bigint; readonly expiresAt: bigint }
  | { readonly name: "RuleCancelled" | "RulePaused" | "RuleResumed" | "RuleUnregistered" }
  | { readonly name: "RuleExecuted"; readonly triggerKey: Hex; readonly amount: bigint }
  | { readonly name: "RuleRefused"; readonly triggerKey: Hex; readonly reason: number }
  | { readonly name: "Alert" | "TriggerForwarded"; readonly triggerKey: Hex; readonly observedAmount: bigint }
  | { readonly name: "Watched"; readonly triggerKey: Hex; readonly counterparty: Address; readonly value: bigint; readonly originTx: Hex }
  | { readonly name: "RuleRegistered" | "RuleNotRegistered"; readonly triggerKind: bigint }
  | { readonly name: "CallbackFailure"; readonly triggerKey: Hex | null };

export type RuleEvent = EventPlace & EventBody;

export interface RuleRef {
  readonly deployment: number;
  readonly chainId: number;
  readonly executor: Address;
  readonly ruleId: bigint;
}

const ALL_ABI = [...EXECUTOR_EVENTS_ABI, ...ENGINE_EVENTS_ABI, ...PROXY_EVENTS_ABI] as const;

function place(log: Log, chainId: number): EventPlace | null {
  if (log.blockNumber === null || log.logIndex === null || log.transactionHash === null) return null;
  return { chainId, blockNumber: log.blockNumber, logIndex: log.logIndex, txHash: log.transactionHash };
}

function callbackFailure(payload: Hex, target: Address, ref: RuleRef): EventBody | null {
  if (!isAddressEqual(target, ref.executor)) return null;
  try {
    const call = decodeFunctionData({ abi: ON_TRIGGER_ABI, data: payload });
    const ruleId = call.args[1];
    const triggerKey = call.functionName === "onTrigger" ? call.args[3] : call.args[2];
    return ruleId === ref.ruleId ? { name: "CallbackFailure", triggerKey } : null;
  } catch {
    return null;
  }
}

function body(log: Log, ref: RuleRef, source: "executor" | "engine"): EventBody | null {
  let decoded;
  try {
    decoded = decodeEventLog({ abi: ALL_ABI, data: log.data, topics: log.topics, strict: true });
  } catch {
    return null;
  }
  const { eventName, args } = decoded;
  if (eventName === "CallbackFailure") return source === "executor" ? callbackFailure(args.payload, args.target, ref) : null;
  if (source === "engine") {
    if (!("executor" in args) || args.chainId !== BigInt(ref.chainId) || !isAddressEqual(args.executor, ref.executor) || args.ruleId !== ref.ruleId) return null;
  } else if (!("ruleId" in args) || "executor" in args || args.ruleId !== ref.ruleId || !isAddressEqual(log.address, ref.executor)) {
    return null;
  }
  switch (eventName) {
    case "RuleCreated":
      return { name: eventName, owner: args.owner, triggerKind: args.triggerKind, triggerChainId: args.triggerChainId, triggerContract: args.triggerContract, minAmount: args.minAmount, everySeconds: args.everySeconds, firstRunAt: args.firstRunAt, expiresAt: args.expiresAt };
    case "RuleCancelled":
    case "RulePaused":
    case "RuleResumed":
    case "RuleUnregistered":
      return { name: eventName };
    case "RuleExecuted":
      return { name: eventName, triggerKey: args.triggerKey, amount: args.amount };
    case "RuleRefused":
      return { name: eventName, triggerKey: args.triggerKey, reason: args.reason };
    case "Alert":
    case "TriggerForwarded":
      return { name: eventName, triggerKey: args.triggerKey, observedAmount: args.observedAmount };
    case "Watched":
      return { name: eventName, triggerKey: args.triggerKey, counterparty: args.counterparty, value: args.value, originTx: args.originTx };
    case "RuleRegistered":
    case "RuleNotRegistered":
      return { name: eventName, triggerKind: args.triggerKind };
  }
}

export function decodeRuleLogs(logs: readonly Log[], chainId: number, ref: RuleRef, source: "executor" | "engine"): RuleEvent[] {
  return logs.flatMap((log) => {
    const at = place(log, chainId);
    const decoded = at === null ? null : body(log, ref, source);
    return at === null || decoded === null ? [] : [{ ...at, ...decoded }];
  });
}
