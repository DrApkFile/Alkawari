import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { TESTNET_REGISTRY } from "../src/registry.ts";
import { diffRules, type DiffField, type RuleSide } from "../src/readback/diff.ts";
import type { RuleInput } from "../src/types.ts";
import { verifyPlan } from "../src/verify/verifyPlan.ts";
import { sampledPlans } from "../scripts/fixture/build.ts";
import { propertyContext } from "../scripts/fixture/arbitraries.ts";
import { context, fixedPlan, percentPlan, schedulePlan } from "./helpers.ts";

const PROPERTY_RUNS = 1500;

function side(raw: unknown): RuleSide {
  const result = verifyPlan(raw, context());
  if (!result.ok) throw new Error(`fixture plan refused: ${result.reason}`);
  return { actionChainId: result.plan.actionChainId, ruleInput: result.plan.ruleInput };
}

function rawDifferences(a: RuleSide, b: RuleSide): DiffField[] {
  const keys = Object.keys(a.ruleInput) as (keyof RuleInput)[];
  const changed = keys.filter((key) => {
    const left = a.ruleInput[key];
    const right = b.ruleInput[key];
    return typeof left === "string" && typeof right === "string" ? left.toLowerCase() !== right.toLowerCase() : left !== right;
  });
  return a.actionChainId === b.actionChainId ? changed : ["actionChain", ...changed];
}

const acceptedSides: readonly RuleSide[] = sampledPlans().flatMap((raw) => {
  const result = verifyPlan(raw, propertyContext());
  return result.ok ? [{ actionChainId: result.plan.actionChainId, ruleInput: result.plan.ruleInput }] : [];
});
const acceptedSide = fc.constantFrom(...acceptedSides);

describe("B01 change diff: current rule vs new rule, field by field", () => {
  it("B01 lists nothing for the same rule", () => {
    expect(diffRules(side(fixedPlan()), side(fixedPlan()), TESTNET_REGISTRY)).toEqual([]);
  });

  it("B01 'make it 3 a day' lists only the per-day cap", () => {
    const before = side(fixedPlan({ limits: { perRun: "1", perDay: "2" }, action: { amount: "1" } }));
    const after = side(fixedPlan({ limits: { perRun: "1", perDay: "3" }, action: { amount: "1" } }));
    expect(diffRules(before, after, TESTNET_REGISTRY)).toEqual([
      { field: "perDay", label: "Most per UTC day", before: "2 USDC", after: "3 USDC" },
    ]);
  });

  it("B01 an address that differs only in letter case is not shown as changed", () => {
    const before = side(fixedPlan());
    const lower = { ...before, ruleInput: { ...before.ruleInput, recipient: before.ruleInput.recipient.toLowerCase() as `0x${string}` } };
    expect(diffRules(before, lower, TESTNET_REGISTRY)).toEqual([]);
  });

  it("B01 moving from a payment trigger to a schedule lists every field that changed, in order", () => {
    const fields = diffRules(side(percentPlan()), side(schedulePlan()), TESTNET_REGISTRY).map((change) => change.field);
    expect(fields).toEqual([
      "actionChain", "triggerKind", "triggerChainId", "triggerToken", "everySeconds", "actionKind", "actionToken", "amount", "percentBps", "expiresAt",
    ]);
  });

  it("B01 property: the diff lists exactly the fields whose on-chain values differ, and every row shows two different texts", () => {
    fc.assert(
      fc.property(acceptedSide, acceptedSide, (a, b) => {
        const changes = diffRules(a, b, TESTNET_REGISTRY);
        expect(changes.map((change) => change.field)).toEqual(rawDifferences(a, b));
        for (const change of changes) expect(change.before).not.toBe(change.after);
      }),
      { numRuns: PROPERTY_RUNS, seed: 4 },
    );
  });
});
