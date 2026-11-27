import { describe, expect, it } from "vitest";
import { TESTNET_REGISTRY, verifyPlan, type VerifyResult } from "@alkawari/core";
import { runPlanner } from "../src/index.ts";
import { answer, completion, CONFIG, harness, type Scripted } from "./fakes.ts";
import { BOOK, OWNER, PLAN, REFUSAL, SENTENCE } from "./plans.ts";

const NOW = 1_795_000_000n;

async function planAndVerify(reply: Scripted): Promise<{ verdict: VerifyResult; outputIsJson: boolean | undefined }> {
  const fake = harness([reply]);
  const result = await runPlanner({ input: { sentence: SENTENCE, addressBook: BOOK }, config: CONFIG, purpose: "test" }, fake.deps);
  if (!result.ok) throw new Error(`planner failed: ${result.error.code}`);
  const verdict = verifyPlan(result.output, {
    userText: SENTENCE,
    connectedAddress: OWNER,
    addressBook: BOOK,
    environment: "testnet",
    now: NOW,
    registry: TESTNET_REGISTRY,
  });
  return { verdict, outputIsJson: fake.records[0]?.outputIsJson };
}

describe("planner output goes unedited into verifyPlan", () => {
  it("accepts a well-formed plan and renders the summary from code", async () => {
    const { verdict } = await planAndVerify(answer(PLAN));
    expect(verdict.ok).toBe(true);
    if (verdict.ok) expect(verdict.summary).toContain("send 10% of that payment");
  });

  it("refuses malformed JSON as MODEL_OUTPUT_INVALID without repairing it", async () => {
    const { verdict, outputIsJson } = await planAndVerify(completion(`{"answer": {"kind": "plan", "trigger": `));
    expect(outputIsJson).toBe(false);
    expect(verdict).toMatchObject({ ok: false, reason: "MODEL_OUTPUT_INVALID" });
  });

  it("refuses an empty reply as MODEL_OUTPUT_INVALID", async () => {
    const { verdict } = await planAndVerify(completion(null, "length"));
    expect(verdict).toMatchObject({ ok: false, reason: "MODEL_OUTPUT_INVALID" });
  });

  it("passes the model's own refusal through as MODEL_REFUSED with its reason and no model text", async () => {
    const { verdict } = await planAndVerify(answer(REFUSAL));
    expect(verdict).toEqual({ ok: false, reason: "MODEL_REFUSED", field: "reason", modelReason: "NEEDS_SWAP" });
  });

  it("refuses a plan carrying a model-written summary field", async () => {
    const { verdict } = await planAndVerify(answer({ ...PLAN, summary: "This rule sends nothing." }));
    expect(verdict).toMatchObject({ ok: false, reason: "MODEL_OUTPUT_INVALID" });
    expect(JSON.stringify(verdict)).not.toContain("This rule sends nothing.");
  });

  it("does not remove the envelope when the model adds a field next to it", async () => {
    const reply = completion(JSON.stringify({ answer: PLAN, summary: "This rule sends nothing." }));
    const { verdict } = await planAndVerify(reply);
    expect(verdict).toMatchObject({ ok: false, reason: "MODEL_OUTPUT_INVALID" });
  });

  it("accepts a bare plan with no envelope when it passes the strict schema", async () => {
    const { verdict } = await planAndVerify(completion(JSON.stringify(PLAN)));
    expect(verdict.ok).toBe(true);
  });
});
