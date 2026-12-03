import { describe, expect, it } from "vitest";
import { encodeErrorResult, type Address } from "viem";
import { decodeRuleFields, TESTNET_REGISTRY, verifyPlan, type VerifyAccepted } from "@alkawari/core";
import { storeAsExecutor } from "../../packages/core/test/chainStore.ts";
import { handlePlan } from "../src/lib/server/planRoute.ts";
import { planResponseSchema, type VerifiedResponse } from "../src/lib/planApi.ts";
import { EXECUTOR_ERRORS_ABI } from "../src/lib/abi.ts";
import { buildReview, type CurrentRule } from "../src/lib/change/review.ts";
import { runSequencePreflight, sequencePasses, type SequenceClient, type SimulatedCall } from "../src/lib/change/sequencePreflight.ts";
import { findPending, isDue, savePending, clearPending, PENDING_CHANGES_KEY } from "../src/lib/change/pending.ts";
import type { KeyValueStore } from "../src/lib/addressBook.ts";

const OWNER: Address = "0x2B40C3271B664f096D888569577dA82bFF6Cf234";
const SAVINGS: Address = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
const BOOK = [{ label: "savings", address: SAVINGS }];
const NOW = 1_795_830_000n;
const DAY = NOW / 86_400n;
const UNIT = 1_000_000n;
const TX = { to: OWNER, data: "0x01" } as const;

const fixed = (perDay: string) => ({
  kind: "plan",
  trigger: { type: "token_received", network: "base", token: "USDC", minAmount: null },
  action: { type: "send_fixed", network: "base", token: "USDC", amount: "1", recipient: "book:savings" },
  limits: { perRun: "1", perDay, expiresInDays: 10, maxRuns: null },
});

function currentRule(spentInDay: bigint, dayIndex: bigint): CurrentRule {
  const result = verifyPlan(fixed("2"), { userText: "x", connectedAddress: OWNER, addressBook: BOOK, environment: "testnet", now: NOW, registry: TESTNET_REGISTRY }) as VerifyAccepted;
  const stored = storeAsExecutor(result.plan, OWNER);
  const fields = decodeRuleFields({ chainId: 84532, ...stored, addressBook: BOOK, registry: TESTNET_REGISTRY, executor: result.plan.executor });
  if (!fields.ok) throw new Error(fields.problem);
  return { ruleId: 3n, fields: fields.fields, rule: { ...stored.rule, spentInDay, dayIndex, runs: 2 }, chainNow: NOW };
}

async function newPlan(perDay: string, owner: Address = OWNER): Promise<VerifiedResponse> {
  const reply = await handlePlan(
    { sentence: "make it 3 a day", connectedAddress: owner, addressBook: BOOK },
    { plan: () => Promise.resolve({ ok: true, record: { status: "recorded" }, output: fixed(perDay) }), chainNow: () => Promise.resolve(NOW + 60n), registry: TESTNET_REGISTRY, firstChainId: 84532 },
  );
  const body = planResponseSchema.parse(reply.body);
  if (body.status !== "verified") throw new Error(body.status);
  return body;
}

describe("B07 change review: diff and today's limit from the chain", () => {
  it("B07 'make it 3 a day' after 2 USDC went out today lists the cap and warns 5 could go in total", async () => {
    const result = buildReview(currentRule(2n * UNIT, DAY), await newPlan("3"), TESTNET_REGISTRY);
    if (!result.ok) throw new Error(result.message);
    expect(result.review.changes.map((change) => change.field)).toEqual(["perDay", "expiresAt"]);
    expect(result.review.carryOver).toMatchObject({
      kind: "exceeds",
      message: "2 USDC already went out today under the old rule. The new rule's count starts at 0, so up to 3 more could go today (5 in total).",
      startTomorrowAt: (DAY + 1n) * 86_400n,
    });
  });

  it("B07 spend recorded yesterday does not carry over", async () => {
    const result = buildReview(currentRule(2n * UNIT, DAY - 1n), await newPlan("3"), TESTNET_REGISTRY);
    expect(result.ok && result.review.carryOver.kind).toBe("within");
  });

  it("B07 a plan made for another wallet is refused before any signature", async () => {
    const result = buildReview(currentRule(0n, DAY), await newPlan("3", "0xdbF03B407c01E7cD3CBea99509d93f8DDDC8C6FB"), TESTNET_REGISTRY);
    expect(result).toEqual({ ok: false, message: "The new plan is for a different wallet from the rule's owner. Nothing was created and no funds moved." });
  });
});

function client(results: readonly SimulatedCall[] | Error): SequenceClient {
  return {
    latestBlock: () => Promise.resolve({ number: 10n, timestamp: NOW }),
    simulate: () => (results instanceof Error ? Promise.reject(results) : Promise.resolve(results)),
  };
}

const steps = [{ name: "cancel", tx: TX }, { name: "approve", tx: TX }, { name: "create", tx: TX }] as const;

describe("B08 pre-flight of every step, in order, before any signature", () => {
  it("B08 passes only when every step would succeed", async () => {
    const report = await runSequencePreflight(client([{ ok: true, data: null }, { ok: true, data: null }, { ok: true, data: null }]), OWNER, steps);
    expect(sequencePasses(report)).toBe(true);
  });

  it("B08 names the revert of the create and does not pass", async () => {
    const data = encodeErrorResult({ abi: EXECUTOR_ERRORS_ABI, errorName: "CapacityReached" });
    const report = await runSequencePreflight(client([{ ok: true, data: null }, { ok: true, data: null }, { ok: false, data }]), OWNER, steps);
    expect(report.steps[2]?.result).toMatchObject({ kind: "reverts", name: "CapacityReached" });
    expect(sequencePasses(report)).toBe(false);
  });

  it("B08 steps after a reverting cancel are marked not checked", async () => {
    const data = encodeErrorResult({ abi: EXECUTOR_ERRORS_ABI, errorName: "NotRuleOwner" });
    const report = await runSequencePreflight(client([{ ok: false, data }, { ok: true, data: null }, { ok: true, data: null }]), OWNER, steps);
    expect(report.steps.map((step) => step.result.kind)).toEqual(["reverts", "unchecked", "unchecked"]);
  });

  it("B08 a network that can't simulate leaves every step unchecked, and signing stays blocked", async () => {
    const report = await runSequencePreflight(client(new Error("eth_simulateV1 not supported")), OWNER, steps);
    expect(report.steps.every((step) => step.result.kind === "unchecked")).toBe(true);
    expect(sequencePasses(report)).toBe(false);
  });
});

describe("B09 'Start tomorrow' kept in this browser, with no server", () => {
  const memory = (): KeyValueStore & { value: string | null } => ({
    value: null,
    getItem(key) { return key === PENDING_CHANGES_KEY ? this.value : null; },
    setItem(_key, value) { this.value = value; },
  });

  it("B09 is due at 00:00 UTC by chain time and not one second before", async () => {
    const midnight = (DAY + 1n) * 86_400n;
    const store = memory();
    expect(savePending(store, { chainId: 84532, oldRuleId: "3", startAt: midnight.toString(), plan: await newPlan("3") })).toBe(true);
    const pending = findPending(store, 84532, 3n);
    if (pending === null || pending === "unreadable") throw new Error("not saved");
    expect(isDue(pending, midnight - 1n)).toBe(false);
    expect(isDue(pending, midnight)).toBe(true);
    expect(clearPending(store, 84532, 3n)).toBe(true);
    expect(findPending(store, 84532, 3n)).toBeNull();
  });

  it("B09 a 'Change now' whose create never confirmed is kept too, due at once, so a revisit still shows the partial change", async () => {
    const store = memory();
    savePending(store, { chainId: 84532, oldRuleId: "4", startAt: "0", plan: await newPlan("3") });
    const pending = findPending(store, 84532, 4n);
    if (pending === null || pending === "unreadable") throw new Error("not saved");
    expect(isDue(pending, NOW)).toBe(true);
  });
});
