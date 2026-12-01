import { isAddressEqual } from "viem";
import {
  capCarryOver,
  decodeCreateRuleCalldata,
  diffRules,
  type CapCarryOver,
  type ChainRule,
  type FieldChange,
  type Registry,
  type RuleFields,
  type RuleInput,
} from "@alkawari/core";
import type { VerifiedResponse } from "../planApi.ts";

export interface CurrentRule {
  readonly ruleId: bigint;
  readonly fields: RuleFields;
  readonly rule: ChainRule;
  readonly chainNow: bigint;
}

export interface ChangeReview {
  readonly newInput: RuleInput;
  readonly changes: readonly FieldChange[];
  readonly carryOver: CapCarryOver;
}

export type ReviewResult = { readonly ok: true; readonly review: ChangeReview } | { readonly ok: false; readonly message: string };

const NOTHING_CHANGED = "Nothing was created and no funds moved.";

export function buildReview(current: CurrentRule, response: VerifiedResponse, registry: Registry): ReviewResult {
  if (!isAddressEqual(response.owner, current.fields.owner)) {
    return { ok: false, message: `The new plan is for a different wallet from the rule's owner. ${NOTHING_CHANGED}` };
  }
  const newInput = decodeCreateRuleCalldata(response.createRule.data);
  if (newInput === null) return { ok: false, message: `The new rule's createRule call could not be read. ${NOTHING_CHANGED}` };
  const changes = diffRules(
    { actionChainId: current.fields.actionChainId, ruleInput: current.fields.ruleInput },
    { actionChainId: response.actionChainId, ruleInput: newInput },
    registry,
  );
  const token = current.fields.display.actionToken ?? (response.approval === null ? null : { symbol: response.approval.symbol, decimals: response.approval.decimals });
  const carryOver: CapCarryOver = token === null
    ? { kind: "within", spentToday: 0n, runsMessage: null }
    : capCarryOver({
        old: { actionKind: current.rule.actionKind, perDay: current.rule.perDay, dayIndex: current.rule.dayIndex, spentInDay: current.rule.spentInDay, runs: current.rule.runs },
        next: { actionKind: newInput.actionKind, perRun: newInput.perRun, perDay: newInput.perDay, maxRuns: newInput.maxRuns },
        chainNow: current.chainNow,
        token,
      });
  return { ok: true, review: { newInput, changes, carryOver } };
}
