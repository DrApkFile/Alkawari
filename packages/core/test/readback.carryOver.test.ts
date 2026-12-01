import { describe, expect, it } from "vitest";
import { ActionKind } from "../src/onchain.ts";
import { capCarryOver, newRuleAllowanceToday, nextUtcMidnight, spentToday, type NewRuleCaps, type OldRuleSpend } from "../src/readback/carryOver.ts";
import { SECONDS_PER_DAY } from "../src/solidity.ts";

const USDC = { symbol: "USDC", decimals: 6 };
const UNIT = 1_000_000n;
const DAY = 20_423n;
const MIDNIGHT = (DAY + 1n) * SECONDS_PER_DAY;

const old: OldRuleSpend = { actionKind: ActionKind.SEND_FIXED, perDay: 2n * UNIT, dayIndex: DAY, spentInDay: 2n * UNIT, runs: 2 };
const next: NewRuleCaps = { actionKind: ActionKind.SEND_FIXED, perRun: UNIT, perDay: 3n * UNIT, maxRuns: 0 };

describe("B02 cap carry-over: today's spend under the old rule plus the new rule's fresh count", () => {
  it("B02 says in plain words that 2 already went and 3 more could go (5 in total)", () => {
    const result = capCarryOver({ old, next, chainNow: MIDNIGHT - 3600n, token: USDC });
    expect(result).toEqual({
      kind: "exceeds",
      spentToday: 2n * UNIT,
      newAllowance: 3n * UNIT,
      total: 5n * UNIT,
      oldPerDay: 2n * UNIT,
      message: "2 USDC already went out today under the old rule. The new rule's count starts at 0, so up to 3 more could go today (5 in total).",
      runsMessage: null,
      startTomorrowAt: MIDNIGHT,
    });
  });

  it("B02 one second before 00:00 UTC the old rule's spend still counts", () => {
    expect(spentToday(old, MIDNIGHT - 1n)).toBe(2n * UNIT);
    expect(capCarryOver({ old, next, chainNow: MIDNIGHT - 1n, token: USDC }).kind).toBe("exceeds");
  });

  it("B02 at exactly 00:00 UTC the executor's day index has moved, so nothing carries over", () => {
    expect(spentToday(old, MIDNIGHT)).toBe(0n);
    expect(capCarryOver({ old, next, chainNow: MIDNIGHT, token: USDC })).toEqual({ kind: "within", spentToday: 0n, runsMessage: null });
  });

  it("B02 one second after 00:00 UTC nothing carries over", () => {
    expect(capCarryOver({ old, next, chainNow: MIDNIGHT + 1n, token: USDC }).kind).toBe("within");
  });

  it("B02 spend recorded on an earlier day is not today's spend", () => {
    expect(spentToday({ ...old, dayIndex: DAY - 1n }, MIDNIGHT - 1n)).toBe(0n);
  });

  it("B02 'Start tomorrow' waits for the next 00:00 UTC, and at 00:00 itself for the one after", () => {
    expect(nextUtcMidnight(MIDNIGHT - 1n)).toBe(MIDNIGHT);
    expect(nextUtcMidnight(MIDNIGHT)).toBe(MIDNIGHT + SECONDS_PER_DAY);
  });

  it("B02 no warning when today's total stays within the old daily cap", () => {
    const roomy = { ...old, perDay: 10n * UNIT };
    expect(capCarryOver({ old: roomy, next, chainNow: MIDNIGHT - 1n, token: USDC }).kind).toBe("within");
  });

  it("B02 no warning when nothing went out today, even if the new cap is higher", () => {
    expect(capCarryOver({ old: { ...old, spentInDay: 0n }, next, chainNow: MIDNIGHT - 1n, token: USDC }).kind).toBe("within");
  });

  it("B02 a total exactly equal to the old cap is within it", () => {
    const tight = { ...old, perDay: 5n * UNIT };
    expect(capCarryOver({ old: tight, next, chainNow: MIDNIGHT - 1n, token: USDC }).kind).toBe("within");
  });

  it("B02 a notify rule moves nothing, on either side", () => {
    expect(capCarryOver({ old, next: { ...next, actionKind: ActionKind.NOTIFY }, chainNow: MIDNIGHT - 1n, token: USDC }).kind).toBe("within");
    expect(spentToday({ ...old, actionKind: ActionKind.NOTIFY }, MIDNIGHT - 1n)).toBe(0n);
  });

  it("B02 the new rule's allowance today is bounded by its run limit", () => {
    expect(newRuleAllowanceToday({ ...next, perDay: 10n * UNIT, maxRuns: 2 })).toBe(2n * UNIT);
    expect(newRuleAllowanceToday({ ...next, maxRuns: 5 })).toBe(3n * UNIT);
  });

  it("B02 a run limit on the new rule notes that its run count starts again", () => {
    const result = capCarryOver({ old, next: { ...next, maxRuns: 4 }, chainNow: MIDNIGHT - 1n, token: USDC });
    expect(result.runsMessage).toBe("The old rule has run 2 times. The new rule's run count starts at 0, so it allows 4 runs of its own.");
  });
});
