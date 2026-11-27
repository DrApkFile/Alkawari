import { afterEach, describe, expect, it, vi } from "vitest";
import { runPlanner, SecretInRecordError, serializeRecord } from "../src/index.ts";
import { answer, CONFIG, FAKE_KEY, harness, rateLimited, type Step } from "./fakes.ts";
import { BOOK, PLAN, SENTENCE } from "./plans.ts";

const SCENARIOS: readonly [string, readonly Step[]][] = [
  ["a success after a 429", [rateLimited("1"), answer(PLAN)]],
  ["a timeout", ["hang"]],
  ["a rejected request", [{ status: 401, body: JSON.stringify({ error: { message: "Invalid API Key" } }) }]],
  ["a network error", ["network_error"]],
];

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the API key never reaches logs, records or results", () => {
  it.each(SCENARIOS)("keeps the key out of console output, the record and the result for %s", async (_name, steps) => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((method) => vi.spyOn(console, method));
    const fake = harness(steps, 20);
    const result = await runPlanner({ input: { sentence: SENTENCE, addressBook: BOOK }, config: CONFIG, purpose: "test" }, fake.deps);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain(FAKE_KEY);
    for (const record of fake.records) expect(serializeRecord(record, FAKE_KEY)).not.toContain(FAKE_KEY);
    expect(fake.requests.every((request) => typeof request.init.body === "string" && !request.init.body.includes(FAKE_KEY))).toBe(true);
  });

  it("sends the key only in the Authorization header", async () => {
    const fake = harness([answer(PLAN)]);
    await runPlanner({ input: { sentence: SENTENCE, addressBook: BOOK }, config: CONFIG, purpose: "test" }, fake.deps);
    expect(new Headers(fake.requests[0]?.init.headers).get("authorization")).toBe(`Bearer ${FAKE_KEY}`);
  });

  it("refuses to write a record that would contain the key", async () => {
    const echo = JSON.stringify({ error: { message: `bad key ${FAKE_KEY}` } });
    const fake = harness([{ status: 401, body: echo }]);
    const result = await runPlanner({ input: { sentence: SENTENCE, addressBook: BOOK }, config: CONFIG, purpose: "test" }, fake.deps);
    expect(() => serializeRecord(result.record, FAKE_KEY)).toThrow(SecretInRecordError);
  });
});
