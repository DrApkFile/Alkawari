import { describe, expect, it } from "vitest";
import { TESTNET_REGISTRY, verifyPlan } from "@alkawari/core";
import { nodePlannerDeps, runPlanner } from "../src/index.ts";
import { BOOK, OWNER, SENTENCE } from "./plans.ts";

const key = process.env["GROQ_API_KEY"];
const LIVE_TIMEOUT_MS = 120_000;
const RECORDS = new URL("../../../evidence/planner-calls/", import.meta.url).pathname;

describe("planner against the real Groq API (skipped without GROQ_API_KEY)", () => {
  it.skipIf(key === undefined || key.trim() === "")("returns output that verifyPlan accepts for the dev-01 sentence", async () => {
    const apiKey = key ?? "";
    const result = await runPlanner(
      { input: { sentence: SENTENCE, addressBook: BOOK }, config: { apiKey }, purpose: "live test (planner.live.test.ts)" },
      nodePlannerDeps(RECORDS, apiKey),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const verdict = verifyPlan(result.output, {
      userText: SENTENCE,
      connectedAddress: OWNER,
      addressBook: BOOK,
      environment: "testnet",
      now: 1_795_000_000n,
      registry: TESTNET_REGISTRY,
    });
    expect(verdict.ok).toBe(true);
  }, LIVE_TIMEOUT_MS);
});
