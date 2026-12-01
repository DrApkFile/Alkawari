import { sha256, stringToBytes, type Hex } from "viem";
import type { Registry } from "../registry.ts";
import { renderSummary } from "../render/summary.ts";
import type { VerifiedPlan } from "../types.ts";
import { diffRules, type FieldChange, type RuleSide } from "./diff.ts";

export interface SignedRule extends RuleSide {
  readonly summary: string;
}

export interface LineChange {
  readonly line: number;
  readonly signed: string | null;
  readonly chain: string | null;
}

export interface ReadBackComparison {
  readonly matches: boolean;
  readonly textMatches: boolean;
  readonly rendered: string;
  readonly fieldChanges: readonly FieldChange[];
  readonly lineChanges: readonly LineChange[];
}

export function summarySha256(summary: string): Hex {
  return sha256(stringToBytes(summary));
}

function lineChanges(signed: string, rendered: string): LineChange[] {
  const left = signed.split("\n");
  const right = rendered.split("\n");
  const count = Math.max(left.length, right.length);
  const changes: LineChange[] = [];
  for (let index = 0; index < count; index += 1) {
    const a = left[index] ?? null;
    const b = right[index] ?? null;
    if (a !== b) changes.push({ line: index + 1, signed: a, chain: b });
  }
  return changes;
}

export function compareReadBack(signed: SignedRule, chainPlan: VerifiedPlan, registry: Registry): ReadBackComparison {
  const rendered = renderSummary(chainPlan);
  const textMatches = rendered === signed.summary;
  const fieldChanges = diffRules(signed, { actionChainId: chainPlan.actionChainId, ruleInput: chainPlan.ruleInput }, registry);
  return {
    matches: textMatches && fieldChanges.length === 0,
    textMatches,
    rendered,
    fieldChanges,
    lineChanges: textMatches ? [] : lineChanges(signed.summary, rendered),
  };
}
