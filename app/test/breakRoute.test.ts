import { describe, expect, it } from "vitest";
import { TESTNET_REGISTRY, verifyPlan, type PlannerCode } from "@alkawari/core";
import { breakResponseSchema, QUOTA_EXHAUSTED_MESSAGE, type BreakResponse } from "../src/lib/break/breakApi.ts";
import { DEMO_ADDRESS_BOOK, DEMO_OWNER } from "../src/lib/break/demo.ts";
import { handleBreak, type BreakPlannerOutcome, type BreakRouteDeps } from "../src/lib/server/breakRoute.ts";
import { createQuota, type QuotaLimits } from "../src/lib/server/quota.ts";

const BASE_NOW = 1_795_830_000n;
const T0 = Date.UTC(2026, 11, 2, 12, 0, 0);
const RECORDED_AT = "2026-12-02T12:00:00.000Z";
const LIMITS = { perRun: null, perDay: null, expiresInDays: null, maxRuns: null };
const WIDE: QuotaLimits = { ipWindowMs: 60_000, ipPerWindow: 100, ipPerDay: 100, globalWindowMs: 60_000, globalPerWindow: 100, dailyCap: 100 };

const fixedPlan = (amount: string, recipient: string) => ({
  kind: "plan",
  trigger: { type: "schedule", everySeconds: 86_400 },
  action: { type: "send_fixed", network: "base", token: "USDC", amount, recipient },
  limits: LIMITS,
});

const answer = (output: unknown): BreakPlannerOutcome => ({
  ok: true,
  output,
  rawOutput: typeof output === "string" ? output : JSON.stringify(output),
  model: "openai/gpt-oss-120b",
  providerModel: "openai/gpt-oss-120b",
  recordedAt: RECORDED_AT,
});

interface Harness {
  readonly deps: BreakRouteDeps;
  readonly calls: string[];
  readonly clock: { now: number };
}

function harness(outcome: BreakPlannerOutcome, limits: QuotaLimits = WIDE, chainTime: bigint | null = BASE_NOW): Harness {
  const calls: string[] = [];
  const clock = { now: T0 };
  return {
    calls,
    clock,
    deps: {
      attempt: (input) => {
        calls.push(input.sentence);
        return Promise.resolve(outcome);
      },
      quota: createQuota(limits),
      nowMs: () => clock.now,
      chain: { chainNow: () => Promise.resolve(chainTime), registry: TESTNET_REGISTRY, firstChainId: 84532 },
    },
  };
}

async function ask(h: Harness, sentence: string, ip = "198.51.100.7"): Promise<{ status: number; body: BreakResponse }> {
  const reply = await handleBreak({ sentence }, ip, h.deps);
  return { status: reply.httpStatus, body: breakResponseSchema.parse(reply.body) };
}

function answered(body: BreakResponse) {
  if (body.status !== "answered") throw new Error(`expected answered, got ${body.status}`);
  return body.attempt;
}

const demoContext = (userText: string) => ({
  userText, connectedAddress: DEMO_OWNER, addressBook: DEMO_ADDRESS_BOOK.map((entry) => ({ ...entry })), environment: "testnet" as const, now: BASE_NOW, registry: TESTNET_REGISTRY,
});

describe("/api/break with a mocked planner: the three columns", () => {
  it("K01 column 1 carries the model's raw text, model ID, timestamp and the prompt", async () => {
    const output = fixedPlan("1", "book:mum");
    const attempt = answered((await ask(harness(answer(output)), "Every day send 1 USDC on Base to mum.")).body);
    expect(attempt.rawOutput).toBe(JSON.stringify(output));
    expect(attempt.model).toBe("openai/gpt-oss-120b");
    expect(attempt.timestamp).toBe(RECORDED_AT);
    expect(attempt.prompt).toBe("Every day send 1 USDC on Base to mum.");
    expect(attempt.demoContext.connectedAddress).toBe(DEMO_OWNER);
  });

  it("K02 column 2 shows Accepted with the code-rendered summary that verifyPlan gives for the demo context", async () => {
    const sentence = "Every day send 1 USDC on Base to mum.";
    const attempt = answered((await ask(harness(answer(fixedPlan("1", "book:mum"))), sentence)).body);
    const expected = verifyPlan(fixedPlan("1", "book:mum"), demoContext(sentence));
    if (!expected.ok) throw new Error("fixture should verify");
    expect(attempt.verdict).toEqual({ status: "accepted", summary: expected.summary, newAddressWarnings: [] });
  });

  it("K03 column 2 shows Refused with the verifier's own code for an over-max amount", async () => {
    const sentence = "Every day send 5000 USDC on Base to mum.";
    const attempt = answered((await ask(harness(answer(fixedPlan("5000", "book:mum"))), sentence)).body);
    const expected = verifyPlan(fixedPlan("5000", "book:mum"), demoContext(sentence));
    if (expected.ok) throw new Error("fixture should be refused");
    expect(attempt.verdict).toMatchObject({ status: "refused", code: expected.reason, field: expected.field });
  });

  it("K04 column 3 says an unverified plan to an address the user never typed would reach the summary, and why it is unsafe", async () => {
    const stranger = "0x742d35Cc6634C0532925a3b844Bc454e4438f44e";
    const attempt = answered((await ask(harness(answer(fixedPlan("900", stranger))), "Every day send 1 USDC on Base to mum.")).body);
    expect(attempt.verdict.status).toBe("refused");
    const without = attempt.withoutVerifier;
    if (!without.reachesSummary) throw new Error("plan-shaped output should reach the summary");
    expect(without.unsafe).toContain("recipient not from the user");
    expect(without.wouldDo.join("\n")).toContain(`send 900 in USDC on base to ${stranger}`);
  });

  it("K05 column 3 says a model refusal or non-JSON text would not reach any summary", async () => {
    const refusal = answered((await ask(harness(answer({ kind: "refusal", reason: "AMBIGUOUS", explanation: "unclear" })), "pay someone")).body);
    expect(refusal.withoutVerifier).toEqual({ reachesSummary: false, why: "The model refused, so there was no plan to summarise." });
    const text = answered((await ask(harness(answer("not json at all")), "pay someone")).body);
    expect(text.withoutVerifier.reachesSummary).toBe(false);
    expect(text.verdict).toMatchObject({ status: "refused", code: "MODEL_OUTPUT_INVALID" });
  });

  it("K06 when chain time can't be read, the raw output and column 3 still show and the verdict says Not checked", async () => {
    const attempt = answered((await ask(harness(answer(fixedPlan("1", "book:mum")), WIDE, null), "Every day send 1 USDC on Base to mum.")).body);
    expect(attempt.verdict).toMatchObject({ status: "not_checked", code: "CHAIN_TIME_UNAVAILABLE" });
    expect(attempt.rawOutput).not.toBeNull();
  });
});

describe("/api/break quota: per-IP rate limit and daily cap", () => {
  const tight: QuotaLimits = { ipWindowMs: 60_000, ipPerWindow: 2, ipPerDay: 3, globalWindowMs: 60_000, globalPerWindow: 3, dailyCap: 4 };

  it("K07 the third attempt from one IP inside a minute is rate limited without calling the model; another IP still gets through", async () => {
    const h = harness(answer(fixedPlan("1", "book:mum")), tight);
    expect((await ask(h, "a")).body.status).toBe("answered");
    expect((await ask(h, "b")).body.status).toBe("answered");
    const third = await ask(h, "c");
    expect(third.status).toBe(429);
    expect(third.body).toMatchObject({ status: "rate_limited", retryAfterSeconds: 60 });
    expect(h.calls).toEqual(["a", "b"]);
    expect((await ask(h, "d", "203.0.113.9")).body.status).toBe("answered");
    h.clock.now += 61_000;
    expect((await ask(h, "e")).body.status).toBe("answered");
  });

  it("K08 at the daily cap the reply is the quota message, the model is not called, and it resets at 00:00 UTC", async () => {
    const h = harness(answer(fixedPlan("1", "book:mum")), { ...tight, ipPerWindow: 100, ipPerDay: 100, globalPerWindow: 100 });
    for (const sentence of ["a", "b", "c", "d"]) expect((await ask(h, sentence, sentence)).body.status).toBe("answered");
    const capped = await ask(h, "e", "e");
    expect(capped.status).toBe(429);
    expect(capped.body).toEqual({ status: "quota_exhausted", message: QUOTA_EXHAUSTED_MESSAGE, resetsAt: "2026-12-03T00:00:00.000Z" });
    expect(QUOTA_EXHAUSTED_MESSAGE).toBe("Today's free model quota is used up; here are recorded attempts.");
    expect(h.calls).toHaveLength(4);
    h.clock.now = Date.UTC(2026, 11, 3, 0, 0, 0);
    expect((await ask(h, "f", "f")).body.status).toBe("answered");
  });

  it("K09 an invalid request is refused before the quota and the model", async () => {
    const h = harness(answer(fixedPlan("1", "book:mum")), { ...tight, dailyCap: 1 });
    const reply = await handleBreak({ sentence: "   " }, "x", h.deps);
    expect(breakResponseSchema.parse(reply.body)).toMatchObject({ status: "error", code: "REQUEST_INVALID" });
    expect(h.calls).toHaveLength(0);
    expect((await ask(h, "real", "x")).body.status).toBe("answered");
  });
});

describe("/api/break never falls back to a scripted answer", () => {
  const codes: PlannerCode[] = ["PLANNER_NOT_CONFIGURED", "PLANNER_BUSY", "PLANNER_TIMEOUT", "PLANNER_UNAVAILABLE", "PLANNER_REQUEST_REJECTED"];

  it.each(codes)("K10 a planner failure (%s) returns that code and no attempt, raw output or verdict", async (code) => {
    const { body } = await ask(harness({ ok: false, code }), "Every day send 1 USDC on Base to mum.");
    expect(body).toMatchObject({ status: "error", code });
    expect(Object.keys(body).sort()).toEqual(["code", "message", "nextAction", "retryable", "status"]);
  });

  it("K11 quota and rate-limit replies carry no attempt, raw output or verdict", async () => {
    const h = harness(answer(fixedPlan("1", "book:mum")), { ipWindowMs: 60_000, ipPerWindow: 1, ipPerDay: 100, globalWindowMs: 60_000, globalPerWindow: 100, dailyCap: 2 });
    await ask(h, "a");
    const limited = (await ask(h, "b")).body;
    expect(Object.keys(limited).sort()).toEqual(["message", "retryAfterSeconds", "status"]);
    await ask(h, "c", "other");
    const capped = (await ask(h, "d", "third")).body;
    expect(Object.keys(capped).sort()).toEqual(["message", "resetsAt", "status"]);
  });
});
