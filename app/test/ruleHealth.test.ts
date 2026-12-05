import { describe, expect, it } from "vitest";
import { ActionKind } from "@alkawari/core";
import { currentRuleBudget, ruleHealth, UTC_DAY_SECONDS } from "../src/lib/ruleHealth.ts";
import { STORED_RULE } from "./ruleFixture.ts";

const FUNDED = { balance: 5_000_000n, allowance: 5_000_000n };
const titles = (read: ReturnType<typeof ruleHealth>) => read.map((item) => item.title);

describe("A-C04 explaining a rule's funding and limits from current chain state", () => {
  it("counts only this UTC day's spending and never shows a negative remaining budget", () => {
    const rule = { ...STORED_RULE, dayIndex: 1n, spentInDay: 3_000_000n };
    expect(currentRuleBudget(rule, UTC_DAY_SECONDS)).toEqual({ spentToday: 3_000_000n, remainingToday: 0n });
    expect(currentRuleBudget(rule, UTC_DAY_SECONDS * 2n)).toEqual({ spentToday: 0n, remainingToday: 2_000_000n });
  });

  it("names insufficient balance, allowance and daily cap separately", () => {
    const rule = { ...STORED_RULE, spentInDay: 2_000_000n };
    expect(titles(ruleHealth(rule, 1_000n, { balance: 0n, allowance: 0n }))).toEqual(["Daily cap reached", "Wallet needs funds", "Token permission needs attention"]);
  });

  it("keeps failed reads unknown rather than inventing zero balances or sufficient funds", () => {
    const issues = ruleHealth(STORED_RULE, 1_000n, { balance: null, allowance: null });
    expect(issues.map((issue) => issue.level)).toEqual(["unknown", "unknown"]);
  });

  it("never asks an alert-only rule for money or token allowance", () => {
    const result = ruleHealth({ ...STORED_RULE, actionKind: ActionKind.NOTIFY }, 1_000n, { balance: null, allowance: null });
    expect(titles(result)).toEqual(["Alert-only rule"]);
    expect(result[0]?.message).toContain("never moves money");
  });

  it("does not call a cancelled, expired, paused or exhausted promise ready", () => {
    for (const rule of [{ ...STORED_RULE, cancelled: true }, { ...STORED_RULE, expiresAt: 1_000n }, { ...STORED_RULE, paused: true }, { ...STORED_RULE, maxRuns: 2, runs: 2 }]) {
      expect(ruleHealth(rule, 1_000n, FUNDED)[0]?.level).toBe("stopped");
    }
  });

  it("qualifies percentage funding instead of predicting the next observed payment amount", () => {
    const result = ruleHealth({ ...STORED_RULE, actionKind: ActionKind.SEND_PERCENT }, 1_000n, FUNDED);
    expect(result[0]?.message).toContain("amount still depends on its trigger");
    expect(ruleHealth(STORED_RULE, 1_000n, FUNDED)[0]?.message).toContain("configured fixed payment");
  });
});
