import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { encodeCreateRule } from "../src/encode/createRule.ts";
import { TESTNET_REGISTRY } from "../src/registry.ts";
import { compareReadBack } from "../src/readback/compare.ts";
import { decodeChainRule } from "../src/readback/decode.ts";
import { renderSummary } from "../src/render/summary.ts";
import type { VerifyAccepted } from "../src/types.ts";
import { verifyPlan } from "../src/verify/verifyPlan.ts";
import { FIXTURE_PATH, sampledPlans } from "../scripts/fixture/build.ts";
import { propertyContext, randomPlan } from "../scripts/fixture/arbitraries.ts";
import { notesOf, storeAsExecutor } from "./chainStore.ts";

const FIXTURE_ACCEPTED = 255;
const PROPERTY_RUNS = 2000;
const BOOK = propertyContext().addressBook;

interface FixtureFile {
  readonly accepted: readonly { readonly id: string; readonly calldata: string }[];
}

const committed = JSON.parse(
  readFileSync(fileURLToPath(new URL(`../../../${FIXTURE_PATH}`, import.meta.url)), "utf8"),
) as FixtureFile;

function acceptedFixturePlans(): { readonly id: string; readonly result: VerifyAccepted }[] {
  return sampledPlans().flatMap((raw, index) => {
    const result = verifyPlan(raw, propertyContext());
    return result.ok ? [{ id: `random-${index}`, result }] : [];
  });
}

function readBackSummary(result: VerifyAccepted): string {
  const stored = storeAsExecutor(result.plan, result.plan.owner);
  const decoded = decodeChainRule(
    { chainId: result.plan.actionChainId, rule: stored.rule, created: stored.created, addressBook: BOOK, registry: TESTNET_REGISTRY, executor: result.plan.executor },
    notesOf(result.plan),
  );
  if (!decoded.ok) throw new Error(`read-back refused: ${decoded.problem} on ${decoded.field}`);
  expect(decoded.plan).toEqual(result.plan);
  return renderSummary(decoded.plan);
}

describe("R01 read-back receipt: plan → encodeCreateRule → executor storage → decode → render", () => {
  const plans = acceptedFixturePlans();

  it("R01 covers exactly the 255 accepted plans of the committed createRule fixture, with the same calldata", () => {
    expect(plans).toHaveLength(FIXTURE_ACCEPTED);
    expect(committed.accepted).toHaveLength(FIXTURE_ACCEPTED);
    expect(plans.map(({ id, result }) => ({ id, calldata: encodeCreateRule(result.plan).data }))).toEqual(
      committed.accepted.map(({ id, calldata }) => ({ id, calldata })),
    );
  });

  it.each(plans.map(({ id, result }) => [id, result] as const))(
    "R01 %s renders the same summary byte for byte after reading the rule back",
    (_id, result) => {
      const summary = readBackSummary(result);
      expect(summary).toBe(result.summary);
      const comparison = compareReadBack(
        { summary: result.summary, actionChainId: result.plan.actionChainId, ruleInput: result.plan.ruleInput },
        result.plan,
        TESTNET_REGISTRY,
      );
      expect(comparison.matches).toBe(true);
    },
  );

  it("R01 property: any plan the verifier accepts reads back to the summary it was signed with", () => {
    fc.assert(
      fc.property(randomPlan, (raw) => {
        const result = verifyPlan(raw, propertyContext());
        if (!result.ok) return;
        expect(readBackSummary(result)).toBe(result.summary);
      }),
      { numRuns: PROPERTY_RUNS, seed: 3 },
    );
  });
});
