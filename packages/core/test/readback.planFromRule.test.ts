import { describe, expect, it } from "vitest";
import { TESTNET_REGISTRY } from "../src/registry.ts";
import { decodeRuleFields } from "../src/readback/decode.ts";
import { planFromRule, remainingDays } from "../src/readback/planFromRule.ts";
import { SECONDS_PER_DAY } from "../src/solidity.ts";
import { verifyPlan } from "../src/verify/verifyPlan.ts";
import { storeAsExecutor } from "./chainStore.ts";
import { NOW, context, fixedPlan, notifyPlan, percentPlan, schedulePlan } from "./helpers.ts";

function currentPlan(raw: unknown) {
  const result = verifyPlan(raw, context());
  if (!result.ok) throw new Error(`fixture plan refused: ${result.reason}`);
  const stored = storeAsExecutor(result.plan, result.plan.owner);
  const fields = decodeRuleFields({ chainId: result.plan.actionChainId, ...stored, addressBook: context().addressBook, registry: TESTNET_REGISTRY, executor: result.plan.executor });
  if (!fields.ok) throw new Error(fields.problem);
  return { result, fields: fields.fields };
}

describe("B03 the current rule, read back, is handed to the planner in its own plan format", () => {
  it.each([
    ["send_percent", percentPlan()],
    ["send_fixed to the address book", fixedPlan({ action: { recipient: "book:friend" }, limits: { maxRuns: 3 } })],
    ["schedule", schedulePlan()],
    ["notify", notifyPlan()],
  ] as const)("B03 a %s rule re-verifies to the same on-chain fields when nothing is changed", (_name, raw) => {
    const { result, fields } = currentPlan(raw);
    const again = verifyPlan(planFromRule(fields, NOW, TESTNET_REGISTRY), context());
    if (!again.ok) throw new Error(again.reason);
    expect(again.plan.ruleInput).toEqual(result.plan.ruleInput);
  });

  it("B03 the remaining time rounds up to whole days, at least 1, and a schedule stays within its maximum", () => {
    expect(remainingDays(NOW + SECONDS_PER_DAY + 1n, NOW, false)).toBe(2);
    expect(remainingDays(NOW, NOW, false)).toBe(1);
    expect(remainingDays(NOW + 30n * SECONDS_PER_DAY, NOW, true)).toBe(7);
  });
});
