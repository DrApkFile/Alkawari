import { isAddressEqual, parseEventLogs, type Address, type Hex, type Log } from "viem";
import { createdFromView, GET_RULE_ABI, GET_RULE_VIEW_ABI, type ChainRule, type ChainRuleView, type CreatedLog, type RuleAbi } from "@alkawari/core";
import { EXECUTOR_EVENTS_ABI } from "./abi.ts";
import { publicClient } from "./clients.ts";

export interface ReadBackIo {
  readonly getRule: (chainId: number, executor: Address, ruleId: bigint) => Promise<ChainRule>;
  readonly getRuleView: (chainId: number, executor: Address, ruleId: bigint) => Promise<ChainRuleView>;
  readonly txLogs: (chainId: number, hash: Hex) => Promise<readonly Log[]>;
  readonly latestTimestamp: (chainId: number) => Promise<bigint>;
}

export interface ChainReadBack {
  readonly rule: ChainRule;
  readonly created: CreatedLog;
  readonly chainNow: bigint;
  readonly executor: Address;
}

export type ReadBackOutcome =
  | { readonly ok: true; readonly value: ChainReadBack }
  | { readonly ok: false; readonly transient: boolean; readonly message: string };

export function createdLogIn(logs: readonly Log[], executor: Address, ruleId: bigint): CreatedLog | null {
  const found = parseEventLogs({ abi: EXECUTOR_EVENTS_ABI, eventName: "RuleCreated", logs: [...logs] }).find(
    (log) => isAddressEqual(log.address, executor) && log.args.ruleId === ruleId,
  );
  if (found === undefined) return null;
  const { owner, triggerKind, triggerChainId, triggerContract, minAmount, everySeconds, expiresAt } = found.args;
  return { owner, triggerKind, triggerChainId, triggerContract, minAmount, everySeconds, expiresAt };
}

export interface RuleTarget {
  readonly chainId: number;
  readonly executor: Address;
  readonly abi: RuleAbi;
}

const NOT_YET = "Could not read the rule back from the chain yet. Nothing changed; try again.";

async function readFullRule(io: ReadBackIo, target: RuleTarget, ruleId: bigint): Promise<ReadBackOutcome> {
  try {
    const [view, chainNow] = await Promise.all([io.getRuleView(target.chainId, target.executor, ruleId), io.latestTimestamp(target.chainId)]);
    return { ok: true, value: { rule: view, created: createdFromView(view), chainNow, executor: target.executor } };
  } catch {
    return { ok: false, transient: true, message: NOT_YET };
  }
}

export async function readRuleBack(io: ReadBackIo, target: RuleTarget, ruleId: bigint, createTx: Hex | null): Promise<ReadBackOutcome> {
  if (target.abi === "v3") return readFullRule(io, target, ruleId);
  if (createTx === null) return { ok: false, transient: true, message: "This older deployment needs its creation transaction to read the trigger. Read older blocks on the rule page, then try again." };
  const { chainId, executor } = target;
  let rule: ChainRule;
  let logs: readonly Log[];
  let chainNow: bigint;
  try {
    [rule, logs, chainNow] = await Promise.all([io.getRule(chainId, executor, ruleId), io.txLogs(chainId, createTx), io.latestTimestamp(chainId)]);
  } catch {
    return { ok: false, transient: true, message: NOT_YET };
  }
  const created = createdLogIn(logs, executor, ruleId);
  if (created === null) return { ok: false, transient: false, message: "The creation transaction carries no RuleCreated event for this rule on this executor." };
  return { ok: true, value: { rule, created, chainNow, executor } };
}

export const liveReadBackIo: ReadBackIo = {
  getRule: (chainId, executor, ruleId) =>
    publicClient(chainId).readContract({ address: executor, abi: GET_RULE_ABI, functionName: "getRule", args: [ruleId] }),
  getRuleView: (chainId, executor, ruleId) =>
    publicClient(chainId).readContract({ address: executor, abi: GET_RULE_VIEW_ABI, functionName: "getRule", args: [ruleId] }),
  txLogs: async (chainId, hash) => (await publicClient(chainId).getTransactionReceipt({ hash })).logs,
  latestTimestamp: async (chainId) => (await publicClient(chainId).getBlock({ blockTag: "latest" })).timestamp,
};
