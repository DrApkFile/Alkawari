import { describe, expect, it } from "vitest";
import { renderSummary, TESTNET_REGISTRY, verifyPlan, type PlannerCode } from "@alkawari/core";
import { handlePlan, type PlannerOutcome, type PlanRouteDeps } from "../src/lib/server/planRoute.ts";
import { planResponseSchema } from "../src/lib/planApi.ts";

const OWNER = "0x2B40C3271B664f096D888569577dA82bFF6Cf234";
const SAVINGS = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
const TYPED = "0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359";
const BASE_NOW = 1_795_830_000n;
const UNICHAIN_NOW = 1_795_830_007n;
const BOOK = [{ label: "savings", address: SAVINGS }];

const LIMITS = { perRun: null, perDay: null, expiresInDays: null, maxRuns: null };
const percentPlan = (network: string, recipient: string) => ({
  kind: "plan",
  trigger: { type: "token_received", network: "base", token: "USDC", minAmount: null },
  action: { type: "send_percent", network, token: "USDC", percentBps: 1000, recipient },
  limits: LIMITS,
});

interface Fake {
  readonly deps: PlanRouteDeps;
  readonly timeReads: number[];
  readonly plannerCalls: number[];
}

function fake(outcome: PlannerOutcome, times: Readonly<Record<number, bigint | null>> = { 84532: BASE_NOW, 1301: UNICHAIN_NOW }): Fake {
  const timeReads: number[] = [];
  const plannerCalls: number[] = [];
  return {
    timeReads,
    plannerCalls,
    deps: {
      plan: () => {
        plannerCalls.push(1);
        return Promise.resolve(outcome);
      },
      chainNow: (chainId) => {
        timeReads.push(chainId);
        return Promise.resolve(times[chainId] ?? null);
      },
      registry: TESTNET_REGISTRY,
      firstChainId: 84532,
    },
  };
}

const request = (sentence: string) => ({ sentence, connectedAddress: OWNER, addressBook: BOOK });

describe("/api/plan handler (mocked planner, real verifier and renderer)", () => {
  it("returns the verified plan, the code-rendered summary and both transactions for an address-book recipient", async () => {
    const harness = fake({ ok: true, record: { status: "recorded" }, output: percentPlan("base", "book:savings") });
    const reply = await handlePlan(request("When I get paid in USDC on Base, send 10% to savings."), harness.deps);
    expect(reply.httpStatus).toBe(200);
    const body = planResponseSchema.parse(reply.body);
    if (body.status !== "verified") throw new Error(`expected verified, got ${body.status}`);
    const expected = verifyPlan(percentPlan("base", "book:savings"), {
      userText: "When I get paid in USDC on Base, send 10% to savings.", connectedAddress: OWNER, addressBook: BOOK, environment: "testnet", now: BASE_NOW, registry: TESTNET_REGISTRY,
    });
    if (!expected.ok) throw new Error("fixture plan should verify");
    expect(body.summary).toBe(renderSummary(expected.plan));
    expect(body.now).toBe(BASE_NOW.toString());
    expect(body.actionChainId).toBe(84532);
    expect(body.approval?.amount).toBe(expected.plan.approval.amount.toString());
    expect(body.approve?.to).toBe(expected.plan.approval.token);
    expect(body.createRule.to).toBe(expected.plan.executor);
    expect(body.newAddressWarnings).toEqual([]);
  });

  it("re-verifies with the action chain's own latest block time when the action is on Unichain (D18)", async () => {
    const harness = fake({ ok: true, record: { status: "recorded" }, output: percentPlan("unichain", "book:savings") });
    const reply = await handlePlan(request("When I get paid on Base, send 10% to savings on Unichain."), harness.deps);
    const body = planResponseSchema.parse(reply.body);
    if (body.status !== "verified") throw new Error(`expected verified, got ${body.status}`);
    expect(body.actionChainId).toBe(1301);
    expect(body.now).toBe(UNICHAIN_NOW.toString());
    expect(harness.timeReads).toEqual([84532, 1301]);
  });

  it("lifts every NEW ADDRESS line of the summary into the warnings for a typed recipient", async () => {
    const sentence = `When I get paid in USDC on Base, send 10% to ${TYPED}.`;
    const body = planResponseSchema.parse((await handlePlan(request(sentence), fake({ ok: true, record: { status: "recorded" }, output: percentPlan("base", TYPED) }).deps)).body);
    if (body.status !== "verified") throw new Error(`expected verified, got ${body.status}`);
    expect(body.newAddressWarnings).toHaveLength(1);
    expect(body.newAddressWarnings[0]).toMatch(/^NEW ADDRESS: 0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359 is not in your address book/);
    expect(body.summary).toContain(body.newAddressWarnings[0]);
  });

  it("refuses an address the model invented with RECIPIENT_NOT_FROM_USER and creates no transactions", async () => {
    const body = planResponseSchema.parse((await handlePlan(request("Send 10% of each payment to my brother."), fake({ ok: true, record: { status: "recorded" }, output: percentPlan("base", TYPED) }).deps)).body);
    expect(body).toMatchObject({ status: "refused", code: "RECIPIENT_NOT_FROM_USER", nextAction: "pick_recipient", modelReason: null });
    expect(JSON.stringify(body)).not.toContain("createRule");
  });

  it("passes a model refusal through as MODEL_REFUSED with its reason, and keeps the model's words only under aiSaid", async () => {
    const explanation = "The recipient is not specified.";
    const reply = await handlePlan(request("Send money to my friend Sam."), fake({ ok: true, record: { status: "recorded" }, output: { kind: "refusal", reason: "AMBIGUOUS", explanation } }).deps);
    const body = planResponseSchema.parse(reply.body);
    expect(body).toMatchObject({ status: "refused", code: "MODEL_REFUSED", modelReason: "AMBIGUOUS", aiSaid: explanation });
    if (body.status !== "refused") throw new Error("expected refused");
    expect(body.message).not.toContain(explanation);
    expect(body.message).toContain("Nothing was created and no funds moved.");
  });

  it("refuses malformed model output with MODEL_OUTPUT_INVALID instead of repairing it", async () => {
    const body = planResponseSchema.parse((await handlePlan(request("Send 5 USDC to savings every day."), fake({ ok: true, record: { status: "recorded" }, output: "{not json" }).deps)).body);
    expect(body).toMatchObject({ status: "refused", code: "MODEL_OUTPUT_INVALID" });
  });

  it.each<PlannerCode>(["PLANNER_NOT_CONFIGURED", "PLANNER_BUSY", "PLANNER_TIMEOUT", "PLANNER_UNAVAILABLE", "PLANNER_REQUEST_REJECTED"])(
    "returns planner failure %s by name with no plan and no fallback",
    async (code) => {
      const harness = fake({ ok: false, code, record: { status: "recorded" } });
      const reply = await handlePlan(request("Send 5 USDC to savings every day."), harness.deps);
      const body = planResponseSchema.parse(reply.body);
      expect(body).toMatchObject({ status: "error", code });
      expect(reply.httpStatus).toBeGreaterThanOrEqual(500);
      expect(harness.timeReads).toEqual([]);
    },
  );

  it("refuses to check a plan when the chain time can't be read", async () => {
    const reply = await handlePlan(request("Send 10% to savings."), fake({ ok: true, record: { status: "recorded" }, output: percentPlan("base", "book:savings") }, { 84532: null }).deps);
    expect(reply.httpStatus).toBe(503);
    expect(reply.body).toMatchObject({ status: "error", code: "CHAIN_TIME_UNAVAILABLE", retryable: true });
  });

  it.each([
    ["no sentence", { sentence: "", connectedAddress: OWNER, addressBook: [] }],
    ["a wallet that is not an address", { sentence: "x", connectedAddress: "0x1234", addressBook: [] }],
    ["a mis-checksummed wallet", { sentence: "x", connectedAddress: OWNER.replace("B40C", "b40c"), addressBook: [] }],
    ["an extra field", { sentence: "x", connectedAddress: OWNER, addressBook: [], apiKey: "x" }],
    ["a body that is not an object", "send 10%"],
  ])("rejects a request with %s before calling the planner", async (_name, body) => {
    const harness = fake({ ok: true, record: { status: "recorded" }, output: percentPlan("base", "book:savings") });
    const reply = await handlePlan(body, harness.deps);
    expect(reply.httpStatus).toBe(400);
    expect(reply.body).toMatchObject({ status: "error", code: "REQUEST_INVALID" });
    expect(harness.plannerCalls).toEqual([]);
  });
});
