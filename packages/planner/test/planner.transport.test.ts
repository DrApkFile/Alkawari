import { describe, expect, it } from "vitest";
import { runPlanner } from "../src/index.ts";
import { answer, CONFIG, harness, rateLimited, type Step } from "./fakes.ts";
import { PLAN, SENTENCE, BOOK } from "./plans.ts";

async function run(steps: readonly Step[], timeoutMs?: number) {
  const fake = harness(steps, timeoutMs);
  const result = await runPlanner({ input: { sentence: SENTENCE, addressBook: BOOK }, config: CONFIG, purpose: "test" }, fake.deps);
  return { ...fake, result };
}

describe("planner transport retries only rate limits, at most twice, and records every attempt", () => {
  it("backs off for the provider's retry-after on a 429, then returns the model's answer", async () => {
    const { result, sleeps, records } = await run([rateLimited("3"), answer(PLAN)]);
    expect(result.ok).toBe(true);
    expect(sleeps).toEqual([3000]);
    expect(records).toHaveLength(1);
    expect(records[0]?.attempts.map((attempt) => [attempt.result, attempt.httpStatus, attempt.waitedBeforeNextMs])).toEqual([
      ["rate_limited", 429, 3000],
      ["ok", 200, null],
    ]);
    expect(records[0]?.usage).toEqual({ promptTokens: 1400, completionTokens: 200, totalTokens: 1600 });
  });

  it("backs off exponentially when a 429 carries no retry-after", async () => {
    const { sleeps } = await run([rateLimited(), rateLimited(), answer(PLAN)]);
    expect(sleeps).toEqual([2000, 4000]);
  });

  it("gives up as PLANNER_BUSY after two retries and says nothing changed", async () => {
    const { result, records, requests } = await run([rateLimited("1"), rateLimited("1"), rateLimited("7")]);
    expect(requests).toHaveLength(3);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("PLANNER_BUSY");
    expect(result.error.message).toContain("Nothing was created and no funds moved.");
    expect(result.retryAfterSeconds).toBe(7);
    expect(records[0]?.attempts).toHaveLength(3);
    expect(records[0]?.outcome).toBe("PLANNER_BUSY");
  });

  it("does not wait when the provider asks for more than 30 seconds", async () => {
    const { result, sleeps } = await run([rateLimited("90")]);
    expect(sleeps).toEqual([]);
    expect(result.ok ? null : result.error.code).toBe("PLANNER_BUSY");
  });

  it("times out as PLANNER_TIMEOUT and does not retry", async () => {
    const { result, records, requests } = await run(["hang"], 20);
    expect(requests).toHaveLength(1);
    expect(result.ok ? null : result.error.code).toBe("PLANNER_TIMEOUT");
    expect(records[0]?.attempts.map((attempt) => attempt.result)).toEqual(["timeout"]);
    expect(records[0]?.rawOutput).toBeNull();
  });

  it("reports a server error or an unreachable provider as PLANNER_UNAVAILABLE without retrying", async () => {
    const server = await run([{ status: 503, body: "{}" }]);
    const network = await run(["network_error"]);
    expect(server.result.ok ? null : server.result.error.code).toBe("PLANNER_UNAVAILABLE");
    expect(network.result.ok ? null : network.result.error.code).toBe("PLANNER_UNAVAILABLE");
    expect(server.requests).toHaveLength(1);
    expect(network.requests).toHaveLength(1);
  });

  it("reports a rejected request as PLANNER_REQUEST_REJECTED with the provider's message on record", async () => {
    const body = JSON.stringify({ error: { message: "schema must have type 'object'", type: "invalid_request_error" } });
    const { result, records } = await run([{ status: 400, body }]);
    expect(result.ok ? null : result.error.code).toBe("PLANNER_REQUEST_REJECTED");
    expect(records[0]?.providerError).toEqual({ code: null, message: "schema must have type 'object'" });
  });

  it("never falls back to another answer: a failure carries no output", async () => {
    const { result } = await run([{ status: 500, body: "" }]);
    expect(result).not.toHaveProperty("output");
  });
});
