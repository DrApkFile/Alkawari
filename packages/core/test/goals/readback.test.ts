import { describe, expect, it } from "vitest";
import { decodeFunctionData } from "viem";
import { compareGoals, encodeGoals, GOALS_ABI, verifyGoals } from "../../src/goals/index.ts";
import { GOAL_TEST_MODEL, GOAL_TEST_SETTINGS, goalContext } from "./fixture.ts";

function fixture() {
  const checked = verifyGoals(GOAL_TEST_MODEL, GOAL_TEST_SETTINGS, goalContext());
  if (!checked.ok) throw new Error(checked.code);
  const call = encodeGoals(checked);
  if (call === null) throw new Error("Controlled deployment missing");
  const decoded = decodeFunctionData({ abi: GOALS_ABI, data: call.data });
  if (decoded.functionName !== "createPlan") throw new Error("Wrong encoded call");
  const plan = { owner: checked.plan.owner, terms: decoded.args[0], createdAt: 10n, dayIndex: 0n, spentInDay: 0n, totalPaid: 0n, runs: 0n, subscriptionKey: `0x${"00".repeat(32)}` as const, paused: false, cancelled: false, completed: false };
  const items = decoded.args[1].map((item) => ({ ...item, periodIndex: 0n, paidInPeriod: 0n, totalPaid: 0n }));
  return { checked, plan, items };
}
describe("G11 goals read-back compares immutable reviewed terms, not mutable progress", () => {
  it("matches exact creation terms after spending, pausing and completion", () => {
    const { checked, plan, items } = fixture();
    expect(compareGoals(checked, { ...plan, totalPaid: 8_000_000n, paused: true, completed: true }, items.map((item) => ({ ...item, totalPaid: item.target })))).toEqual([]);
  });
  it("detects an altered summary commitment and daily limit independently", () => {
    const { checked, plan, items } = fixture();
    expect(compareGoals(checked, { ...plan, terms: { ...plan.terms, summaryHash: `0x${"ab".repeat(32)}`, perDay: 1n } }, items)).toEqual(["terms.perDay", "terms.summaryHash"]);
  });
  it("detects reversed priorities and a missing entry", () => {
    const { checked, plan, items } = fixture();
    expect(compareGoals(checked, plan, [...items].reverse())).toEqual(["entry 1", "entry 2"]);
    expect(compareGoals(checked, plan, items.slice(0, 1))).toEqual(["entry count"]);
  });
  it("does not give an undeployed draft a matching-chain result", () => {
    const { checked, plan, items } = fixture();
    expect(compareGoals({ ...checked, plan: { ...checked.plan, deployment: null } }, plan, items)).toEqual(["The reviewed draft has no deployed signing target."]);
  });
});
