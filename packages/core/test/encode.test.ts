import { describe, expect, it } from "vitest";
import { decodeFunctionData, toFunctionSelector } from "viem";
import { CREATE_RULE_ABI, encodeCreateRule } from "../src/encode/createRule.ts";
import { verifyPlan } from "../src/verify/verifyPlan.ts";
import { context, fixedPlan, notifyPlan, percentPlan, schedulePlan } from "./helpers.ts";

const CREATE_RULE_SIGNATURE =
  "createRule((uint8,uint256,address,uint256,uint64,uint8,address,address,uint256,uint16,uint256,uint256,uint64,uint32))";

describe("encodeCreateRule produces the exact createRule calldata for a verified plan", () => {
  it.each([["percent", percentPlan()], ["fixed", fixedPlan()], ["schedule", schedulePlan()], ["notify", notifyPlan()]])(
    "round-trips the %s rule through the createRule ABI",
    (_label, raw) => {
      const result = verifyPlan(raw, context());
      if (!result.ok) throw new Error(result.reason);
      const call = encodeCreateRule(result.plan);
      const decoded = decodeFunctionData({ abi: CREATE_RULE_ABI, data: call.data });
      expect(decoded.functionName).toBe("createRule");
      expect(decoded.args[0]).toEqual(result.plan.ruleInput);
      expect(call.to).toBe(result.plan.executor);
      expect(call.chainId).toBe(result.plan.actionChainId);
      expect(call.data.slice(0, 10)).toBe(toFunctionSelector(CREATE_RULE_SIGNATURE));
    },
  );

  it("orders the tuple exactly as the RuleInput struct", () => {
    const result = verifyPlan(percentPlan(), context());
    if (!result.ok) throw new Error(result.reason);
    const { ruleInput } = result.plan;
    expect(encodeCreateRule(result.plan).tuple).toEqual([
      ruleInput.triggerKind, ruleInput.triggerChainId, ruleInput.triggerToken, ruleInput.minAmount,
      ruleInput.everySeconds, ruleInput.actionKind, ruleInput.actionToken, ruleInput.recipient, ruleInput.amount,
      ruleInput.percentBps, ruleInput.perRun, ruleInput.perDay, ruleInput.expiresAt, ruleInput.maxRuns,
    ]);
  });
});
