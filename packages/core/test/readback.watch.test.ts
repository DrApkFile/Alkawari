import { describe, expect, it } from "vitest";
import { createdFromView } from "../src/readback/chainRule.ts";
import { compareReadBack } from "../src/readback/compare.ts";
import { decodeChainRule, decodeRuleFields } from "../src/readback/decode.ts";
import { planFromRule } from "../src/readback/planFromRule.ts";
import { verifyPlan } from "../src/verify/verifyPlan.ts";
import type { VerifyAccepted, VerifyContext } from "../src/types.ts";
import { notesOf, storeAsExecutor, viewOf } from "./chainStore.ts";
import { DEMO_NFT, NOW, V3_REGISTRY, approvalPlan, nftPlan, watchContext } from "./helpers.ts";

const BOOK_CONTEXT = watchContext({ userText: "tell me when my apes leave", addressBook: [{ label: "apes", address: DEMO_NFT }] });

function accepted(raw: unknown, ctx: VerifyContext): VerifyAccepted {
  const result = verifyPlan(raw, ctx);
  if (!result.ok) throw new Error(`refused: ${result.reason}`);
  return result;
}

const CASES = [
  ["NFT typed", nftPlan(), watchContext()],
  ["NFT from the book", nftPlan({ trigger: { contract: "book:apes" } }), BOOK_CONTEXT],
  ["approval with threshold", approvalPlan(), watchContext()],
  ["approval of any amount, 2 runs", approvalPlan({ trigger: { minAmount: null }, limits: { maxRuns: 2 } }), watchContext()],
] as const;

describe("R01 watch rules read back from the full getRule alone (deployment 3)", () => {
  it.each(CASES)("R01 %s: getRule → decode → the same plan and the same summary", (_name, raw, ctx) => {
    const result = accepted(raw, ctx);
    const view = viewOf(storeAsExecutor(result.plan, result.plan.owner), NOW);
    const decoded = decodeChainRule(
      { chainId: result.plan.actionChainId, rule: view, created: createdFromView(view), addressBook: ctx.addressBook, registry: V3_REGISTRY, executor: result.plan.executor },
      notesOf(result.plan),
    );
    if (!decoded.ok) throw new Error(`${decoded.problem} on ${decoded.field}`);
    expect(decoded.plan.ruleInput).toEqual(result.plan.ruleInput);
    expect(decoded.plan.contractSource).toEqual(result.plan.contractSource);
    const comparison = compareReadBack({ summary: result.summary, actionChainId: result.plan.actionChainId, ruleInput: result.plan.ruleInput }, decoded.plan, V3_REGISTRY);
    expect(comparison.matches).toBe(true);
  });

  it.each(CASES)("B03 %s: the rule handed back to the planner re-verifies to the same fields", (_name, raw, ctx) => {
    const result = accepted(raw, ctx);
    const view = viewOf(storeAsExecutor(result.plan, result.plan.owner), NOW);
    const fields = decodeRuleFields({ chainId: result.plan.actionChainId, rule: view, created: createdFromView(view), addressBook: ctx.addressBook, registry: V3_REGISTRY, executor: result.plan.executor });
    if (!fields.ok) throw new Error(fields.problem);
    const again = accepted(planFromRule(fields.fields, NOW, V3_REGISTRY), ctx);
    expect(again.plan.ruleInput).toEqual(result.plan.ruleInput);
  });

  it("R01 a watch rule whose stored key was built for another kind is LOG_MISMATCH on subscriptionKey", () => {
    const result = accepted(approvalPlan(), watchContext());
    const stored = storeAsExecutor(result.plan, result.plan.owner);
    const view = { ...viewOf(stored, NOW), triggerKind: 3 };
    const fields = decodeRuleFields({ chainId: 84532, rule: view, created: createdFromView(view), addressBook: [], registry: V3_REGISTRY, executor: result.plan.executor });
    expect(fields).toMatchObject({ ok: false, problem: "LOG_MISMATCH", field: "subscriptionKey" });
  });
});
