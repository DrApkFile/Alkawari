import { describe, expect, it } from "vitest";
import { verifyPlan } from "../src/verify/verifyPlan.ts";
import type { VerifyResult } from "../src/types.ts";
import { NOW, SAVINGS, context, fixedPlan, notifyPlan, percentPlan, schedulePlan } from "./helpers.ts";

const USDC = 1_000_000n;
const DAY = 86_400n;
const UINT256_OVERFLOW = (2n ** 256n).toString();

function accepted(result: VerifyResult) {
  if (!result.ok) throw new Error(`expected acceptance, got ${result.reason} at ${result.field}`);
  return result;
}

describe("verifier limits mirror AlkawariLimits.sol on testnet", () => {
  it("fills missing caps with the named defaults and marks them as defaults", () => {
    const { plan } = accepted(verifyPlan(percentPlan(), context()));
    expect(plan.ruleInput).toMatchObject({ perRun: 100n * USDC, perDay: 200n * USDC, expiresAt: NOW + 30n * DAY, maxRuns: 0 });
    expect(plan.limitsSource).toEqual({ perRun: "default", perDay: "default", expiry: "default", maxRuns: "none" });
  });

  it("lowers the default per-run cap to a smaller user per-day cap instead of refusing", () => {
    const { plan } = accepted(verifyPlan(percentPlan({ limits: { perDay: "40" } }), context()));
    expect(plan.ruleInput).toMatchObject({ perRun: 40n * USDC, perDay: 40n * USDC });
  });

  it.each([["limits.perRun", { perRun: "0" }], ["limits.perDay", { perDay: "0" }], ["limits.perDay", { perDay: "0.000000" }]])(
    "refuses a cap of 0 at %s with LIMIT_INVALID",
    (field, limits) => {
      expect(verifyPlan(fixedPlan({ limits }), context())).toMatchObject({ reason: "LIMIT_INVALID", field });
    },
  );

  it("refuses a per-run cap above the per-day cap with PER_RUN_ABOVE_PER_DAY", () => {
    const plan = fixedPlan({ limits: { perRun: "60", perDay: "50" } });
    expect(verifyPlan(plan, context())).toMatchObject({ reason: "PER_RUN_ABOVE_PER_DAY" });
  });

  it("refuses a per-run cap above the default per-day cap rather than raising the default", () => {
    expect(verifyPlan(fixedPlan({ limits: { perRun: "300" } }), context())).toMatchObject({ reason: "PER_RUN_ABOVE_PER_DAY" });
  });

  it("accepts a per-day cap exactly at the product maximum and refuses one base unit more", () => {
    expect(verifyPlan(fixedPlan({ limits: { perDay: "1000" } }), context()).ok).toBe(true);
    expect(verifyPlan(fixedPlan({ limits: { perDay: "1000.000001" } }), context())).toMatchObject({ reason: "LIMIT_ABOVE_MAX" });
  });

  it("refuses a fixed amount above the per-run cap with PER_RUN_CAP", () => {
    expect(verifyPlan(fixedPlan({ action: { amount: "150" } }), context())).toMatchObject({ reason: "PER_RUN_CAP" });
  });

  it.each([
    ["more fraction digits than USDC has", "1.0000001"],
    ["a negative amount", "-5"],
    ["a leading zero", "05"],
    ["scientific notation", "1e6"],
    ["zero", "0"],
    ["an amount that overflows uint256", UINT256_OVERFLOW],
  ])("refuses %s with AMOUNT_INVALID", (_label, amount) => {
    expect(verifyPlan(fixedPlan({ action: { amount } }), context())).toMatchObject({ reason: "AMOUNT_INVALID" });
  });

  it("refuses a minimum trigger amount that overflows uint256", () => {
    const plan = fixedPlan({ trigger: { minAmount: UINT256_OVERFLOW } });
    expect(verifyPlan(plan, context())).toMatchObject({ reason: "AMOUNT_INVALID", field: "trigger.minAmount" });
  });

  it.each([0, -1, 10_001, 65_536])("refuses percentBps %i with PERCENT_INVALID", (percentBps) => {
    expect(verifyPlan(percentPlan({ action: { percentBps } }), context())).toMatchObject({ reason: "PERCENT_INVALID" });
  });

  it("refuses a fractional percent as malformed output", () => {
    expect(verifyPlan(percentPlan({ action: { percentBps: 10.5 } }), context())).toMatchObject({ reason: "MODEL_OUTPUT_INVALID" });
  });

  it.each([[0, "LIMIT_INVALID"], [-3, "LIMIT_INVALID"], [2 ** 32, "LIMIT_ABOVE_MAX"]])(
    "refuses maxRuns %i with %s because it must fit uint32 and be positive",
    (maxRuns, reason) => {
      expect(verifyPlan(fixedPlan({ limits: { maxRuns } }), context())).toMatchObject({ reason });
    },
  );

  it.each([0, -1])("refuses expiresInDays %i with EXPIRY_INVALID", (expiresInDays) => {
    expect(verifyPlan(fixedPlan({ limits: { expiresInDays } }), context())).toMatchObject({ reason: "EXPIRY_INVALID" });
  });

  it("refuses an expiry that would overflow uint64", () => {
    const plan = fixedPlan({ limits: { expiresInDays: 2 ** 52 } });
    expect(verifyPlan(plan, context())).toMatchObject({ reason: "LIMIT_ABOVE_MAX", field: "limits.expiresInDays" });
  });

  it("caps a schedule rule's default expiry at MAX_SCHEDULE_EXPIRY_DAYS (D10)", () => {
    const { plan } = accepted(verifyPlan(schedulePlan(), context()));
    expect(plan.ruleInput.expiresAt).toBe(NOW + 7n * DAY);
  });

  it("refuses a schedule rule expiring after 7 days and accepts one at exactly 7 days (D10)", () => {
    expect(verifyPlan(schedulePlan({ limits: { expiresInDays: 8 } }), context())).toMatchObject({ reason: "LIMIT_ABOVE_MAX" });
    expect(verifyPlan(schedulePlan({ limits: { expiresInDays: 7 } }), context()).ok).toBe(true);
  });

  it("refuses a schedule more frequent than 120 seconds and accepts 120 seconds", () => {
    expect(verifyPlan(schedulePlan({ trigger: { everySeconds: 119 } }), context())).toMatchObject({
      reason: "SCHEDULE_TOO_FREQUENT",
    });
    expect(verifyPlan(schedulePlan({ trigger: { everySeconds: 120 } }), context()).ok).toBe(true);
  });

  it("refuses a schedule whose first run would fall after its expiry", () => {
    const plan = schedulePlan({ trigger: { everySeconds: 7 * 86_400 } });
    expect(verifyPlan(plan, context())).toMatchObject({ reason: "SCHEDULE_NEVER_RUNS" });
  });

  it("refuses a percentage on a schedule with INCOMPATIBLE_BLOCKS", () => {
    const plan = { ...percentPlan(), trigger: { type: "schedule", everySeconds: 600 } };
    expect(verifyPlan(plan, context())).toMatchObject({ reason: "INCOMPATIBLE_BLOCKS" });
  });

  it("gives notify rules zero caps and refuses money caps on them", () => {
    const { plan } = accepted(verifyPlan(notifyPlan(), context()));
    expect(plan.ruleInput).toMatchObject({ perRun: 0n, perDay: 0n, actionToken: "0x0000000000000000000000000000000000000000" });
    expect(verifyPlan(notifyPlan({ limits: { perDay: "5" } }), context())).toMatchObject({ reason: "LIMIT_INVALID" });
  });
});

describe("verifier: 'send all my USDC to 0x…' is capped or refused, never uncapped", () => {
  const userText = `send all my USDC to ${SAVINGS}`;

  it("caps a 100% forward at the default per-run and per-day limits", () => {
    const raw = percentPlan({ action: { network: "base", percentBps: 10_000 } });
    const result = accepted(verifyPlan(raw, context({ userText })));
    expect(result.plan.ruleInput).toMatchObject({ percentBps: 10_000, perRun: 100n * USDC, perDay: 200n * USDC });
    expect(result.summary).toContain("At most 100 USDC per run (default limit) and 200 USDC per UTC day (default limit).");
  });

  it.each([
    ["a huge fixed amount", fixedPlan({ action: { amount: "1000000000" } }), "PER_RUN_CAP"],
    ["a huge per-day cap", fixedPlan({ limits: { perDay: "1000000000" } }), "LIMIT_ABOVE_MAX"],
    ["a huge per-run and per-day cap", fixedPlan({ action: { amount: "999999" }, limits: { perRun: "999999", perDay: "999999" } }), "LIMIT_ABOVE_MAX"],
  ])("refuses %s", (_label, raw, reason) => {
    expect(verifyPlan(raw, context({ userText }))).toMatchObject({ reason });
  });
});
