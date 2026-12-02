import { describe, expect, it } from "vitest";
import { TESTNET_REGISTRY, type Plan } from "@alkawari/core";
import { handlePlan, verifierText, type PlannerOutcome, type PlanRouteDeps } from "../src/lib/server/planRoute.ts";
import { planRequestSchema, planResponseSchema } from "../src/lib/planApi.ts";

const OWNER = "0x2B40C3271B664f096D888569577dA82bFF6Cf234";
const TYPED = "0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359";
const STRANGER = "0xdbF03B407c01E7cD3CBea99509d93f8DDDC8C6FB";
const NOW = 1_795_830_000n;

const current = (recipient: string, perDay: string): Plan => ({
  kind: "plan",
  trigger: { type: "token_received", network: "base", token: "USDC", minAmount: null },
  action: { type: "send_fixed", network: "base", token: "USDC", amount: "1", recipient },
  limits: { perRun: "1", perDay, expiresInDays: 20, maxRuns: null },
});

function deps(output: unknown, seen: unknown[]): PlanRouteDeps {
  return {
    plan: (input) => {
      seen.push(input);
      const outcome: PlannerOutcome = { ok: true, record: { status: "recorded" }, output };
      return Promise.resolve(outcome);
    },
    chainNow: () => Promise.resolve(NOW),
    registry: TESTNET_REGISTRY,
    firstChainId: 84532,
  };
}

const changeRequest = (currentRule: unknown) => ({ sentence: "make it 3 a day", connectedAddress: OWNER, addressBook: [], currentRule });

describe("B05 /api/plan change requests", () => {
  it("B05 sends the planner the sentence with the read-back current rule, and returns the signing notes", async () => {
    const seen: unknown[] = [];
    const reply = await handlePlan(changeRequest(current(TYPED, "2")), deps(current(TYPED, "3"), seen));
    const body = planResponseSchema.parse(reply.body);
    expect(seen).toEqual([{ sentence: "make it 3 a day", addressBook: [], currentRule: current(TYPED, "2") }]);
    if (body.status !== "verified") throw new Error(`expected verified, got ${body.status}`);
    expect(body.notes).toEqual({ limitsSource: { perRun: "user", perDay: "user", expiry: "user", maxRuns: "none" }, approvalDays: "20" });
  });

  it("B05 the current rule's typed recipient counts as the user's text; any other address is still refused", async () => {
    const refused = planResponseSchema.parse((await handlePlan(changeRequest(current(TYPED, "2")), deps(current(STRANGER, "3"), []))).body);
    expect(refused).toMatchObject({ status: "refused", code: "RECIPIENT_NOT_FROM_USER" });
  });

  it("B05 the verifier text is the sentence plus the current recipient only when that recipient is an address", () => {
    const parse = (rule: Plan) => planRequestSchema.parse(changeRequest(rule));
    expect(verifierText(parse(current(TYPED, "2")))).toBe(`make it 3 a day\n${TYPED}`);
    expect(verifierText(parse(current("book:mum", "2")))).toBe("make it 3 a day");
    expect(verifierText(parse(current("self", "2")))).toBe("make it 3 a day");
  });

  it("B05 a current rule that is not in the plan format is rejected before the planner is called", async () => {
    const seen: unknown[] = [];
    const reply = await handlePlan(changeRequest({ ...current(TYPED, "2"), extra: 1 }), deps(current(TYPED, "3"), seen));
    expect(reply.body).toMatchObject({ status: "error", code: "REQUEST_INVALID" });
    expect(seen).toEqual([]);
  });
});
