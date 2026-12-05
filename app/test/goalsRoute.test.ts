import { describe, expect, it, vi } from "vitest";
import { handleGoalsPlan, type GoalsRouteDeps } from "../src/lib/server/goalsRoute.ts";
import { checkGoalResponse, goalsRequestSchema, goalsResponseSchema } from "../src/lib/goals/api.ts";
import type { PlannerOutcome } from "../src/lib/server/planRoute.ts";
import { GOAL_TEST_MODEL, GOAL_TEST_SETTINGS, GOAL_TEST_TEXT, GOAL_TEST_NOW, goalContext } from "../../packages/core/test/goals/fixture.ts";

vi.mock("../src/lib/goals/deployments.ts", () => ({ goalsDeployment: () => null, goalProtectedAddresses: () => [] }));

const request = goalsRequestSchema.parse({ sentence: GOAL_TEST_TEXT, connectedAddress: goalContext().connectedAddress, addressBook: goalContext().addressBook, settings: GOAL_TEST_SETTINGS });
function harness(output: unknown = GOAL_TEST_MODEL) {
  const deps: GoalsRouteDeps = { plan: vi.fn((): Promise<PlannerOutcome> => Promise.resolve({ ok: true, output, record: { status: "recorded" } })), context: vi.fn(() => Promise.resolve({ now: GOAL_TEST_NOW.toString(), deployment: null, policy: null })) };
  return deps;
}
describe("G10 goals endpoint with controlled model output and real verifier", () => {
  it("returns an honestly unsigned draft when no deployment exists, and the browser independently verifies it", async () => {
    const reply = await handleGoalsPlan(request, harness());
    const response = goalsResponseSchema.parse(reply.body);
    expect(reply.httpStatus).toBe(200);
    if (response.status !== "checked") throw new Error("Expected checked draft");
    expect(response.summary).toContain("No goals deployment is configured");
    expect(checkGoalResponse(request, response)?.checked.plan.deployment).toBeNull();
    expect(checkGoalResponse(request, { ...response, summary: "Unreviewed replacement" })).toBeNull();
  });
  it("rejects unknown request properties and excessive precision before calling the model", async () => {
    const deps = harness();
    expect((await handleGoalsPlan({ ...request, calldata: "0x" }, deps)).httpStatus).toBe(400);
    expect((await handleGoalsPlan({ ...request, settings: { ...request.settings, perRun: "0.0000001" } }, deps)).body).toMatchObject({ status: "refused", code: "GOAL_LIMIT_INVALID" });
    expect(deps.plan).not.toHaveBeenCalled();
  });
  it("refuses unavailable chain time without a fabricated timestamp or model call", async () => {
    const deps = harness();
    const reply = await handleGoalsPlan(request, { ...deps, context: () => Promise.reject(new Error("offline")) });
    expect(reply.body).toMatchObject({ status: "refused", code: "GOAL_CHAIN_UNAVAILABLE" });
    expect(deps.plan).not.toHaveBeenCalled();
  });
  it("passes a planner outage through without substituting a plan", async () => {
    const reply = await handleGoalsPlan(request, { ...harness(), plan: () => Promise.resolve({ ok: false, code: "PLANNER_NOT_CONFIGURED", record: { status: "not_recorded", reason: "Controlled outage" } }) });
    expect(reply.httpStatus).toBe(503);
    expect(reply.body).toMatchObject({ status: "error", code: "PLANNER_NOT_CONFIGURED" });
    expect(reply.body).not.toHaveProperty("summary");
  });
  it("refuses an invented recipient and model output containing hidden extra fields", async () => {
    for (const output of [{ ...GOAL_TEST_MODEL, items: [{ label: "trip", recipient: "0x1111111111111111111111111111111111111111", target: "5", repeatDays: null }] }, { ...GOAL_TEST_MODEL, transaction: "0x" }]) {
      expect((await handleGoalsPlan(request, harness(output))).body.status).toBe("refused");
    }
  });
});
