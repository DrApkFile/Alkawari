import { describe, expect, it } from "vitest";
import { decodeFunctionData, getAddress } from "viem";
import { GOALS_ABI, encodeGoals, goalAmount, renderGoalsSummary, verifyGoals } from "../../src/goals/index.ts";
import { summarySha256 } from "../../src/readback/compare.ts";
import { GOAL_TEST_MODEL, GOAL_TEST_SETTINGS, GOAL_TEST_RECIPIENT, GOAL_TEST_EXECUTOR, goalContext } from "./fixture.ts";

describe("G10 deterministic goals verification", () => {
  it("resolves only user contacts and preserves bill priority, target amounts and exact-day periods", () => {
    const result = verifyGoals(GOAL_TEST_MODEL, GOAL_TEST_SETTINGS, goalContext());
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.code);
    expect(result.plan.items).toMatchObject([{ label: "rent", recipient: GOAL_TEST_RECIPIENT, target: 3_000_000n, intervalSeconds: 86_400n }, { label: "trip", target: 5_000_000n, intervalSeconds: 0n }]);
    expect(result.plan.terms).toMatchObject({ perRun: 10_000_000n, perDay: 20_000_000n, walletPerDay: 30_000_000n, protectedBalance: 50_000_000n, expectedPolicyVersion: 0n });
  });

  it.each(["0.0000001", "1e3", "-1", "01", "9999999999999999999999999999999999999999999999999999999999999999999999999999999"])("refuses invalid target or amount %s without rounding", (target) => {
    expect(goalAmount(target)).toBeNull();
    expect(verifyGoals({ ...GOAL_TEST_MODEL, items: [{ ...GOAL_TEST_MODEL.items[0], target }] }, GOAL_TEST_SETTINGS, goalContext()).ok).toBe(false);
  });

  it("refuses a model-supplied recipient that does not appear in the sentence", () => {
    const model = { ...GOAL_TEST_MODEL, items: [{ label: "trip", recipient: GOAL_TEST_RECIPIENT, target: "5", repeatDays: null }] };
    expect(verifyGoals(model, GOAL_TEST_SETTINGS, goalContext())).toMatchObject({ ok: false, code: "GOAL_RECIPIENT_NOT_FROM_USER" });
    expect(verifyGoals(model, GOAL_TEST_SETTINGS, goalContext({ userText: `save 5 USDC for trip to ${GOAL_TEST_RECIPIENT}` })).ok).toBe(true);
  });

  it("refuses paying the owner, token, legacy executor or new goals executor", () => {
    const ctx = goalContext();
    for (const address of [ctx.connectedAddress, ctx.registry.chains[0]?.tokens[0]?.address, ctx.registry.chains[0]?.executor, GOAL_TEST_EXECUTOR]) {
      if (address === undefined) throw new Error("Missing test registry entry");
      const model = { ...GOAL_TEST_MODEL, items: [{ label: "trip", recipient: address, target: "5", repeatDays: null }] };
      expect(verifyGoals(model, GOAL_TEST_SETTINGS, { ...ctx, userText: `save for trip ${address}` })).toMatchObject({ ok: false, code: "GOAL_RECIPIENT_INVALID" });
    }
  });

  it("refuses a savings entry before a bill and a bill larger than the available per-trigger cap", () => {
    expect(verifyGoals({ ...GOAL_TEST_MODEL, items: [...GOAL_TEST_MODEL.items].reverse() }, GOAL_TEST_SETTINGS, goalContext())).toMatchObject({ ok: false, code: "GOAL_PRIORITY_INVALID" });
    expect(verifyGoals(GOAL_TEST_MODEL, { ...GOAL_TEST_SETTINGS, perRun: "2" }, goalContext())).toMatchObject({ ok: false, code: "GOAL_BILL_TOO_LARGE" });
    expect(verifyGoals(GOAL_TEST_MODEL, { ...GOAL_TEST_SETTINGS, walletPerDay: "2" }, goalContext())).toMatchObject({ ok: false, code: "GOAL_BILL_TOO_LARGE" });
  });

  it("does not invent labels, accept duplicate labels or approximate monthly bills", () => {
    expect(verifyGoals({ ...GOAL_TEST_MODEL, items: [{ label: "invented", recipient: "book:savings", target: "5", repeatDays: null }] }, GOAL_TEST_SETTINGS, goalContext())).toMatchObject({ ok: false, code: "GOAL_LABEL_INVALID" });
    expect(verifyGoals({ ...GOAL_TEST_MODEL, items: [GOAL_TEST_MODEL.items[0], GOAL_TEST_MODEL.items[0]] }, GOAL_TEST_SETTINGS, goalContext())).toMatchObject({ ok: false, code: "GOAL_LABEL_INVALID" });
    expect(verifyGoals(GOAL_TEST_MODEL, GOAL_TEST_SETTINGS, goalContext({ userText: "pay rent monthly then save for trip" }))).toMatchObject({ ok: false, code: "GOAL_MONTH_UNSUPPORTED" });
  });

  it("rejects unknown fields and preserves a model refusal rather than constructing a fallback plan", () => {
    expect(verifyGoals({ ...GOAL_TEST_MODEL, hiddenRecipient: GOAL_TEST_EXECUTOR }, GOAL_TEST_SETTINGS, goalContext())).toMatchObject({ ok: false, code: "GOAL_MODEL_INVALID" });
    expect(verifyGoals({ kind: "refusal", reason: "UNSUPPORTED", explanation: "Swaps are unsupported" }, GOAL_TEST_SETTINGS, goalContext())).toMatchObject({ ok: false, code: "GOAL_MODEL_REFUSED" });
  });

  it("requires a read policy on a configured deployment and refuses silently overwritten policy settings", () => {
    expect(verifyGoals(GOAL_TEST_MODEL, GOAL_TEST_SETTINGS, goalContext({ policy: null }))).toMatchObject({ ok: false, code: "GOAL_CHAIN_UNAVAILABLE" });
    expect(verifyGoals(GOAL_TEST_MODEL, GOAL_TEST_SETTINGS, goalContext({ policy: { version: 2n, perDay: 2_000_000n, protectedBalance: 0n, paused: true } }))).toMatchObject({ ok: false, code: "GOAL_POLICY_CHANGED" });
  });

  it("refuses schedules that never fit before expiry or exceed the schedule lifetime", () => {
    const model = { ...GOAL_TEST_MODEL, trigger: { type: "schedule", everySeconds: 86_400 } };
    expect(verifyGoals(model, { ...GOAL_TEST_SETTINGS, expiresInDays: 1 }, goalContext())).toMatchObject({ ok: false, code: "GOAL_TRIGGER_UNSUPPORTED" });
    expect(verifyGoals(model, { ...GOAL_TEST_SETTINGS, expiresInDays: 8 }, goalContext())).toMatchObject({ ok: false, code: "GOAL_TRIGGER_UNSUPPORTED" });
    expect(verifyGoals(model, GOAL_TEST_SETTINGS, goalContext()).ok).toBe(true);
  });
});

describe("G11 the approved goals summary is code-written and bound to the exact create call", () => {
  it("encodes the same order, caps, recipient and SHA-256 commitment shown in the review", () => {
    const result = verifyGoals(GOAL_TEST_MODEL, GOAL_TEST_SETTINGS, goalContext());
    if (!result.ok) throw new Error(result.code);
    expect(result.summary).toBe(renderGoalsSummary(result.plan));
    expect(result.summaryHash).toBe(summarySha256(result.summary));
    expect(result.summary).toContain("share a 30 USDC UTC-day budget");
    expect(result.summary).toContain("Keep at least 50 USDC");
    const call = encodeGoals(result);
    if (call === null) throw new Error("Expected a configured goals call");
    expect(call.to).toBe(getAddress(GOAL_TEST_EXECUTOR));
    const decoded = decodeFunctionData({ abi: GOALS_ABI, data: call.data });
    if (decoded.functionName !== "createPlan") throw new Error("Wrong method");
    expect(decoded.args[0]).toMatchObject({ summaryHash: result.summaryHash, protectedBalance: 50_000_000n, walletPerDay: 30_000_000n });
    expect(decoded.args[1].map((entry) => entry.label)).toEqual(["rent", "trip"]);
  });

  it("labels an undeployed draft and makes it impossible to encode a signing call", () => {
    const result = verifyGoals(GOAL_TEST_MODEL, GOAL_TEST_SETTINGS, goalContext({ deployment: null, policy: null }));
    if (!result.ok) throw new Error(result.code);
    expect(result.summary).toContain("No goals deployment is configured");
    expect(encodeGoals(result)).toBeNull();
  });

  it("keeps an existing paused shared policy visible instead of implying activation", () => {
    const result = verifyGoals(GOAL_TEST_MODEL, GOAL_TEST_SETTINGS, goalContext({ policy: { version: 2n, perDay: 30_000_000n, protectedBalance: 50_000_000n, paused: true } }));
    if (!result.ok) throw new Error(result.code);
    expect(result.summary).toContain("shared wallet policy is paused");
    expect(result.plan.terms.expectedPolicyVersion).toBe(2n);
  });
});
