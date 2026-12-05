import { describe, expect, it } from "vitest";
import { encodeGoals } from "@alkawari/core/goals";
import { checkGoalResponse, goalsCheckedSchema, goalsRequestSchema, type GoalContextWire } from "../src/lib/goals/api.ts";
import { goalsDeployment } from "../src/lib/goals/deployments.ts";
import { handleGoalsPlan } from "../src/lib/server/goalsRoute.ts";
import { GOAL_TEST_MODEL, GOAL_TEST_SETTINGS, GOAL_TEST_TEXT, GOAL_TEST_NOW, goalContext } from "../../packages/core/test/goals/fixture.ts";

const target = goalsDeployment(84532);
if (target === null) throw new Error("The activated testnet goals deployment must be recorded");
const deployment = { executor: target.executor, engine: target.engine };
const policy = { perDay: "0", protectedBalance: "0", version: "0", paused: false };
const request = goalsRequestSchema.parse({ sentence: GOAL_TEST_TEXT, connectedAddress: goalContext().connectedAddress, addressBook: goalContext().addressBook, settings: GOAL_TEST_SETTINGS });
async function checkedWith(context: GoalContextWire) {
  const reply = await handleGoalsPlan(request, { plan: () => Promise.resolve({ ok: true, output: GOAL_TEST_MODEL, record: { status: "recorded" } }), context: () => Promise.resolve(context) });
  return goalsCheckedSchema.parse(reply.body);
}

describe("G10 activated goals manifest with controlled planner and policy reads", () => {
  it("independently verifies a configured review and encodes only the recorded executor", async () => {
    const response = await checkedWith({ now: GOAL_TEST_NOW.toString(), deployment, policy });
    const review = checkGoalResponse(request, response);
    expect(review).not.toBeNull();
    if (review === null) throw new Error("Expected independently checked review");
    expect(encodeGoals(review.checked)?.to).toBe(target.executor);
    expect(review.checked.plan.terms.expectedPolicyVersion).toBe(0n);
    expect(checkGoalResponse(request, { ...response, summary: "Unreviewed replacement" })).toBeNull();
  });
  it("refuses internally consistent server reviews that replace the executor, engine or recorded deployment", async () => {
    const wrong = "0x3333333333333333333333333333333333333333";
    const contexts: readonly GoalContextWire[] = [
      { now: GOAL_TEST_NOW.toString(), deployment: { ...deployment, executor: wrong }, policy },
      { now: GOAL_TEST_NOW.toString(), deployment: { ...deployment, engine: wrong }, policy },
      { now: GOAL_TEST_NOW.toString(), deployment: null, policy: null },
    ];
    for (const context of contexts) expect(checkGoalResponse(request, await checkedWith(context))).toBeNull();
  });
});
