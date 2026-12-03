import { decodeEventLog, decodeFunctionData, isAddressEqual, parseAbi, type Address, type Hex, type Log } from "viem";

export const NOTIFIER_EVENTS_ABI = parseAbi([
  "event RuleExecuted(uint256 indexed ruleId, bytes32 indexed triggerKey, uint256 amount)",
  "event RuleRefused(uint256 indexed ruleId, bytes32 indexed triggerKey, uint8 reason)",
  "event Alert(uint256 indexed ruleId, bytes32 indexed triggerKey, uint256 observedAmount)",
  "event Watched(uint256 indexed ruleId, bytes32 indexed triggerKey, address indexed counterparty, uint256 value, bytes32 originTx)",
]);

export const CALLBACK_FAILURE_ABI = parseAbi(["event CallbackFailure(address indexed target, bytes payload)"]);

export const CALLBACK_ABI = parseAbi([
  "function onTrigger(address reactive_, uint256 ruleId_, uint256 observedAmount_, bytes32 triggerKey_)",
  "function onWatch(address reactive_, uint256 ruleId_, bytes32 triggerKey_, address counterparty_, uint256 value_, bytes32 originTx_)",
]);

export interface EventPlace {
  readonly chainId: number;
  readonly blockNumber: bigint;
  readonly txHash: Hex;
  readonly logIndex: number;
  readonly ruleId: bigint;
}

export type EventBody =
  | { readonly kind: "RuleExecuted"; readonly amount: bigint }
  | { readonly kind: "RuleRefused"; readonly reason: number }
  | { readonly kind: "Alert"; readonly observedAmount: bigint }
  | { readonly kind: "Watched"; readonly counterparty: Address; readonly value: bigint; readonly originTx: Hex }
  | { readonly kind: "CallbackFailure"; readonly entry: "onTrigger" | "onWatch" };

export type NotifierEvent = EventPlace & EventBody;

function placeOf(log: Log, chainId: number, ruleId: bigint): EventPlace | null {
  if (log.blockNumber === null || log.transactionHash === null || log.logIndex === null) return null;
  return { chainId, blockNumber: log.blockNumber, txHash: log.transactionHash, logIndex: log.logIndex, ruleId };
}

function executorEvent(log: Log, chainId: number): NotifierEvent | null {
  let decoded;
  try {
    decoded = decodeEventLog({ abi: NOTIFIER_EVENTS_ABI, data: log.data, topics: log.topics, strict: true });
  } catch {
    return null;
  }
  const place = placeOf(log, chainId, decoded.args.ruleId);
  if (place === null) return null;
  switch (decoded.eventName) {
    case "RuleExecuted":
      return { ...place, kind: "RuleExecuted", amount: decoded.args.amount };
    case "RuleRefused":
      return { ...place, kind: "RuleRefused", reason: decoded.args.reason };
    case "Alert":
      return { ...place, kind: "Alert", observedAmount: decoded.args.observedAmount };
    case "Watched":
      return { ...place, kind: "Watched", counterparty: decoded.args.counterparty, value: decoded.args.value, originTx: decoded.args.originTx };
  }
}

function failureEvent(log: Log, chainId: number, executor: Address): NotifierEvent | null {
  let payload: Hex;
  try {
    const decoded = decodeEventLog({ abi: CALLBACK_FAILURE_ABI, data: log.data, topics: log.topics, strict: true });
    if (!isAddressEqual(decoded.args.target, executor)) return null;
    payload = decoded.args.payload;
  } catch {
    return null;
  }
  try {
    const call = decodeFunctionData({ abi: CALLBACK_ABI, data: payload });
    const place = placeOf(log, chainId, call.args[1]);
    return place === null ? null : { ...place, kind: "CallbackFailure", entry: call.functionName };
  } catch {
    return null;
  }
}

export function decodeLogs(logs: readonly Log[], chainId: number, executor: Address, proxy: Address): NotifierEvent[] {
  const events = logs.flatMap((log) => {
    const event = isAddressEqual(log.address, executor) ? executorEvent(log, chainId) : isAddressEqual(log.address, proxy) ? failureEvent(log, chainId, executor) : null;
    return event === null ? [] : [event];
  });
  return events.sort((a, b) => (a.blockNumber === b.blockNumber ? a.logIndex - b.logIndex : a.blockNumber < b.blockNumber ? -1 : 1));
}
