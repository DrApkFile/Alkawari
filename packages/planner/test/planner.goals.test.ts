import { describe, expect, it } from "vitest";
import { GOALS_PROFILE, GOALS_RESPONSE_SCHEMA, runPlanner } from "../src/index.ts";
import { buildRequest, RESPONSE_SCHEMA_HASH, sha256 } from "../src/request.ts";
import { CONFIG, answer, harness, rateLimited } from "./fakes.ts";

const input = { sentence: "Pay rent to landlord then fund my trip", addressBook: [{ label: "landlord", address: "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed" }] };
const output = { kind: "goals", trigger: { type: "token_received", network: "base", minAmount: null }, items: [{ label: "rent", recipient: "book:landlord", target: "3", repeatDays: 1 }] };

describe("G10 goals use their own schema and provenance without changing ordinary promise planning", () => {
  it("sends contact labels without leaking their address values into the goals model message", () => {
    const request = buildRequest(input, GOALS_PROFILE);
    expect(request.body).toContain("contactLabels");
    expect(request.body).toContain("landlord");
    expect(request.body).not.toContain(input.addressBook[0]?.address);
    expect(request.body).toContain("alkawari_goals");
    expect(buildRequest(input).body).not.toContain("contactLabels");
  });

  it("records the actual goals prompt and response-schema hash, including retries", async () => {
    const fake = harness([rateLimited("0"), answer(output)]);
    const result = await runPlanner({ input, config: CONFIG, purpose: "goals test", profile: GOALS_PROFILE }, fake.deps);
    expect(result.ok).toBe(true);
    expect(result.record.responseSchemaHash).toBe(sha256(JSON.stringify(GOALS_RESPONSE_SCHEMA)));
    expect(result.record.responseSchemaHash).not.toBe(RESPONSE_SCHEMA_HASH);
    expect(result.record.attempts).toHaveLength(2);
    if (result.ok) expect(result.output).toEqual(output);
    expect(fake.records).toHaveLength(1);
  });
});
