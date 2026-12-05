import { encodeFunctionData, isAddressEqual, parseAbi, parseEventLogs, type Address, type Hex } from "viem";
import type { ChainRule } from "@alkawari/core";
import { EXECUTOR_EVENTS_ABI } from "./abi.ts";
import type { TxState } from "./receipts.ts";

export type RuleAction = "pause" | "resume" | "cancel";
export interface ActionTarget {
  readonly chainId: number;
  readonly executor: Address;
  readonly ruleId: bigint;
}

export const ACTION_LABELS = { pause: "Pause this rule", resume: "Resume this rule", cancel: "Cancel this rule" } as const;
export const ACTION_EVENTS = { pause: "RulePaused", resume: "RuleResumed", cancel: "RuleCancelled" } as const;
const FUNCTIONS = { pause: "pauseRule", resume: "resumeRule", cancel: "cancelRule" } as const;
const ABI = parseAbi(["function pauseRule(uint256 ruleId_)", "function resumeRule(uint256 ruleId_)", "function cancelRule(uint256 ruleId_)"]);

export function encodeRuleAction(action: RuleAction, target: ActionTarget) {
  return { chainId: target.chainId, to: target.executor, data: encodeFunctionData({ abi: ABI, functionName: FUNCTIONS[action], args: [target.ruleId] }) };
}

export function allowedRuleActions(rule: ChainRule, owner: Address | null, now: bigint): readonly RuleAction[] {
  if (owner === null || !isAddressEqual(rule.owner, owner) || rule.cancelled) return [];
  const finished = now >= rule.expiresAt || (rule.maxRuns !== 0 && rule.runs >= rule.maxRuns);
  return finished ? ["cancel"] : [rule.paused ? "resume" : "pause", "cancel"];
}

export function actionConfirmed(action: RuleAction, target: ActionTarget, tx: TxState): boolean {
  if (tx.state !== "Confirmed") return false;
  return parseEventLogs({ abi: EXECUTOR_EVENTS_ABI, logs: tx.receipt.logs, strict: true }).some((log) => log.eventName === ACTION_EVENTS[action] && isAddressEqual(log.address, target.executor) && log.args.ruleId === target.ruleId);
}

export function actionStateMatches(action: RuleAction, rule: ChainRule): boolean {
  if (action === "cancel") return rule.cancelled;
  return action === "pause" ? rule.paused : !rule.paused;
}

export function actionKey(target: ActionTarget): string {
  return `${target.chainId}:${target.executor.toLowerCase()}:${target.ruleId.toString()}`;
}

export interface SubmittedRuleAction {
  readonly action: RuleAction;
  readonly hash: Hex;
  readonly account: Address;
}
