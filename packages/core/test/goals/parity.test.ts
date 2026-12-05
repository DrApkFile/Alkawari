import { describe, expect, it } from "vitest";
import { GOAL_LIMITS, GOAL_REASON_NAMES, GOAL_TERMS_COMPONENTS, GOAL_ITEM_INPUT_COMPONENTS, GOAL_ITEM_COMPONENTS, GOAL_PLAN_COMPONENTS, GOAL_POLICY_COMPONENTS } from "../../src/goals/index.ts";
import { literalConstant, readContract, structFields } from "../solidity-source.ts";

const source = readContract("src/goals/GoalTypes.sol");
describe("G10 goals wire layout and execution-limit parity", () => {
  it("keeps entry limits equal to the executor's single fixed-array capacity", () => {
    expect(GOAL_LIMITS.MAX_ITEMS).toBe(Number(literalConstant(source, "GOAL_ITEM_CAPACITY")));
    expect(source).toContain("MAX_ITEMS = GOAL_ITEM_CAPACITY");
    for (const name of ["MAX_LABEL_BYTES", "MAX_OWNER_PLANS", "MAX_INTERVAL_DAYS"] as const) expect(GOAL_LIMITS[name]).toBe(Number(literalConstant(source, name)));
  });
  it("keeps every named refusal at its exact Solidity enum position", () => {
    const body = /enum GoalReason\s*\{([^}]+)\}/s.exec(source)?.[1];
    expect(body?.split(",").map((name) => name.trim()).filter(Boolean)).toEqual(GOAL_REASON_NAMES);
  });
  it.each([["GoalPlanInput", GOAL_TERMS_COMPONENTS], ["GoalItemInput", GOAL_ITEM_INPUT_COMPONENTS], ["GoalItem", GOAL_ITEM_COMPONENTS], ["GoalPolicy", GOAL_POLICY_COMPONENTS], ["GoalPlan", GOAL_PLAN_COMPONENTS]] as const)("encodes and reads %s with the exact Solidity field order", (name, components) => {
    expect(components.map((item) => ({ name: item.name, type: item.type === "tuple" ? "GoalPlanInput" : item.type }))).toEqual(structFields(source, name));
  });
});
