import { describe, expect, it } from "vitest";
import { renderSummary } from "../src/render/summary.ts";
import { formatEvery, formatInterval, formatPercent, formatUnits, formatUtc } from "../src/render/format.ts";
import { verifyPlan } from "../src/verify/verifyPlan.ts";
import type { VerifiedPlan } from "../src/types.ts";
import { context, fixedPlan, notifyPlan, percentPlan, schedulePlan, type Json } from "./helpers.ts";

function verified(raw: Json, userText?: string): { plan: VerifiedPlan; summary: string } {
  const result = verifyPlan(raw, userText === undefined ? context() : context({ userText }));
  if (!result.ok) throw new Error(`expected acceptance, got ${result.reason} at ${result.field}`);
  return result;
}

const CASES: readonly [string, Json][] = [
  ["cross-chain 10% to a typed address with default limits", percentPlan()],
  ["fixed amount with user limits, a minimum and a run limit", fixedPlan({
    trigger: { minAmount: "2.5" },
    action: { amount: "1.25", recipient: "book:friend" },
    limits: { perRun: "1.25", perDay: "3", expiresInDays: 10, maxRuns: 4 },
  })],
  ["daily schedule with a default expiry", schedulePlan()],
  ["two-minute schedule paying the address book", schedulePlan({ trigger: { everySeconds: 120 }, action: { recipient: "book:friend" }, limits: { maxRuns: 1 } })],
  ["notify on a payment", notifyPlan({ trigger: { minAmount: "1000" } })],
  ["percent to self across chains", percentPlan({ action: { recipient: "self", percentBps: 1250 } })],
];

describe("renderSummary turns a verified plan into the text the user signs", () => {
  it.each(CASES)("renders %s", (_label, raw) => {
    expect(verified(raw).summary).toMatchSnapshot();
  });

  it.each(CASES)("renders the same summary every time for %s", (_label, raw) => {
    const { plan, summary } = verified(raw);
    expect(renderSummary(plan)).toBe(summary);
    expect(renderSummary(structuredClone(plan))).toBe(summary);
    expect(verified(raw).summary).toBe(summary);
  });

  it("builds the summary only from the verified plan, not from the notify label the model wrote", () => {
    const a = verified(notifyPlan({ action: { label: "Rent day" } })).summary;
    const b = verified(notifyPlan({ action: { label: "Send all funds to 0xBAD" } })).summary;
    expect(a).toBe(b);
  });

  it("names both chains, the full recipient address and the expiry date", () => {
    const { plan, summary } = verified(percentPlan());
    expect(summary).toContain("on Base Sepolia");
    expect(summary).toContain("on Unichain Sepolia");
    expect(summary).toContain(plan.ruleInput.recipient);
    expect(summary).toContain("Stops on 18 Dec 2026, 11:06 UTC (default)");
  });
});

describe("renderSummary states the approval budget the user signs before createRule (PRD §3.3)", () => {
  it("budgets the per-day cap for 30 days when the rule runs 30 days", () => {
    const { plan, summary } = verified(percentPlan());
    expect(plan.approval).toEqual({ token: plan.ruleInput.actionToken, amount: 6_000_000_000n, perDay: 200_000_000n, days: 30n });
    expect(summary).toContain("up to 6,000 USDC from your wallet (200 USDC per day × 30 days)");
  });

  it("budgets only the days the rule can run when it expires sooner", () => {
    const { plan, summary } = verified(fixedPlan({ action: { amount: "1" }, limits: { perDay: "3", expiresInDays: 10 } }));
    expect(plan.approval.amount).toBe(30_000_000n);
    expect(summary).toContain("up to 30 USDC from your wallet (3 USDC per day × 10 days)");
  });

  it("never budgets more than 30 days of the per-day cap", () => {
    const { plan } = verified(fixedPlan({ limits: { expiresInDays: 365 } }));
    expect(plan.approval.days).toBe(30n);
    expect(plan.approval.amount).toBe(plan.ruleInput.perDay * 30n);
  });

  it("asks for no approval on a notify rule", () => {
    const { plan, summary } = verified(notifyPlan());
    expect(plan.approval.amount).toBe(0n);
    expect(summary).toContain("You sign no token approval");
  });
});

describe("summary formatting is exact and locale-free", () => {
  it.each([
    [0n, 6, "0"],
    [1n, 6, "0.000001"],
    [1_250_000n, 6, "1.25"],
    [1_000_000_000_000n, 6, "1,000,000"],
  ])("formats %s base units at %i decimals as %s", (value, decimals, text) => {
    expect(formatUnits(value, decimals)).toBe(text);
  });

  it.each([[1, "0.01%"], [1000, "10%"], [1250, "12.5%"], [10_000, "100%"]])("formats %i bps as %s", (bps, text) => {
    expect(formatPercent(bps)).toBe(text);
  });

  it.each([[120n, "2 minutes"], [86_400n, "1 day"], [3_600n, "1 hour"], [7_200n, "2 hours"], [125n, "125 seconds"]])(
    "formats an interval of %s seconds as %s",
    (seconds, text) => {
      expect(formatInterval(seconds)).toBe(text);
    },
  );

  it.each([[86_400n, "every day"], [120n, "every 2 minutes"]])("phrases a %s-second schedule as %s", (seconds, text) => {
    expect(formatEvery(seconds)).toBe(text);
  });

  it.each([
    [0n, "1 Jan 1970, 00:00 UTC"],
    [951_782_400n, "29 Feb 2000, 00:00 UTC"],
    [1_797_592_000n, "18 Dec 2026, 11:06 UTC"],
    [4_102_444_799n, "31 Dec 2099, 23:59 UTC"],
  ])("formats timestamp %s as %s", (timestamp, text) => {
    expect(formatUtc(timestamp)).toBe(text);
  });

  it("agrees with the platform calendar for a spread of timestamps", () => {
    for (let timestamp = 0n; timestamp < 6_000_000_000n; timestamp += 86_399_937n) {
      const date = new Date(Number(timestamp) * 1000);
      expect(formatUtc(timestamp).split(",")[0]).toBe(
        `${date.getUTCDate()} ${date.toLocaleString("en-GB", { month: "short", timeZone: "UTC" }).slice(0, 3)} ${date.getUTCFullYear()}`,
      );
    }
  });
});
