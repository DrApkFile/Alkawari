import { describe, expect, it } from "vitest";
import type { TransactionReceipt } from "viem";
import { changeOutcome, PARTIAL_FAILURE, type ChangeProgress, type StepState } from "../src/lib/change/outcome.ts";

const HASH = `0x${"ef".repeat(32)}` as const;
const RECEIPT = { status: "success", logs: [] } as unknown as TransactionReceipt;
const ok: StepState = { phase: "done", tx: { state: "Confirmed", hash: HASH, blockNumber: 5n, receipt: RECEIPT } };
const reverted: StepState = { phase: "done", tx: { state: "Failed", hash: HASH, blockNumber: 5n } };
const unknown: StepState = { phase: "done", tx: { state: "UNKNOWN", hash: HASH } };
const declined: StepState = { phase: "declined", message: "You declined to send the transaction in your wallet. Nothing was sent." };
const idle: StepState = { phase: "idle" };

const progress = (over: Partial<ChangeProgress>): ChangeProgress => ({ cancel: idle, approve: idle, create: idle, startAt: null, newRuleId: null, ...over });

describe("B06 partial failure after the cancel is never hidden", () => {
  it.each([
    ["the create reverts", { create: reverted }, "Creating the new rule reverted on chain."],
    ["the create is declined in the wallet", { create: declined }, "Creating the new rule: You declined to send the transaction in your wallet. Nothing was sent."],
    ["the create has no receipt yet", { create: unknown }, "Creating the new rule was sent but has no receipt yet (UNKNOWN). Do not send it again; read it again first."],
    ["the approval reverts", { approve: reverted }, "The approval reverted on chain."],
    ["the approval is declined", { approve: declined }, "The approval: You declined to send the transaction in your wallet. Nothing was sent."],
  ] as const)("B06 shows 'old rule cancelled, new rule not created' when %s", (_name, over, detail) => {
    expect(changeOutcome(progress({ cancel: ok, ...over }))).toEqual({ tone: "bad", headline: PARTIAL_FAILURE, detail });
  });

  it("B06 the same holds when the cancel was confirmed on an earlier visit", () => {
    expect(changeOutcome(progress({ cancel: { phase: "confirmedEarlier" }, create: reverted }))?.headline).toBe(PARTIAL_FAILURE);
  });

  it("B06 a confirmed create without a RuleCreated event is a partial failure, not a success", () => {
    expect(changeOutcome(progress({ cancel: ok, approve: ok, create: ok }))).toMatchObject({ tone: "bad", headline: PARTIAL_FAILURE });
  });

  it("B06 every failure state of the new rule after a confirmed cancel reads as a partial failure", () => {
    const failures: readonly StepState[] = [reverted, unknown, declined];
    for (const approve of [null, ok, ...failures]) {
      for (const create of [idle, ...failures]) {
        const outcome = changeOutcome(progress({ cancel: ok, approve, create }));
        const failed = failures.includes(create) || (approve !== null && failures.includes(approve));
        if (failed) expect(outcome?.headline).toBe(PARTIAL_FAILURE);
        else expect(outcome?.headline).toBe("Old rule cancelled. The new rule is not created yet.");
      }
    }
  });
});

describe("B06 the other outcomes", () => {
  it("B06 nothing is shown before any signature", () => {
    expect(changeOutcome(progress({}))).toBeNull();
  });

  it("B06 a reverted cancel says nothing changed", () => {
    expect(changeOutcome(progress({ cancel: reverted }))).toMatchObject({ tone: "bad", headline: "Nothing changed: the old rule still runs and no new rule was created." });
  });

  it("B06 an UNKNOWN cancel holds the new rule back", () => {
    expect(changeOutcome(progress({ cancel: unknown }))).toMatchObject({ tone: "notice", headline: "Cancel not confirmed yet. The new rule will not be offered until it is." });
  });

  it("B06 'Start tomorrow' says when the new rule is offered and that no rule runs until then", () => {
    expect(changeOutcome(progress({ cancel: ok, startAt: 1_796_256_000n }))).toEqual({
      tone: "notice",
      headline: "Old rule cancelled. The new rule is not created yet.",
      detail: "The new rule is offered for signing after 2026-12-03 00:00 UTC by chain time; keep this page open or come back to it. Until it is, no rule is running.",
    });
  });

  it("B06 a full change names the new rule", () => {
    expect(changeOutcome(progress({ cancel: ok, approve: ok, create: ok, newRuleId: 9n }))).toEqual({ tone: "ok", headline: "Old rule cancelled and new rule 9 created.", detail: null });
  });
});
