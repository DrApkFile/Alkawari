import { z } from "zod";
import { describe, expect, it } from "vitest";
import { plannerOutputSchema } from "@alkawari/core";
import { buildRequest, readPlannerConfig, SYSTEM_PROMPT } from "../src/index.ts";
import { PLAN_BRANCH, REFUSAL_BRANCH } from "../src/responseSchema.ts";
import { BOOK, SENTENCE } from "./plans.ts";

const requestShape = z.object({
  model: z.string(),
  temperature: z.number(),
  messages: z.array(z.object({ role: z.string(), content: z.string() })),
  response_format: z.object({ type: z.string(), json_schema: z.object({ name: z.string(), strict: z.boolean() }) }),
});

function propertyKeys(schema: unknown): string[] {
  return Object.keys(z.object({ properties: z.record(z.string(), z.unknown()) }).parse(schema).properties).sort();
}

function branches(schema: unknown): unknown[] {
  return z.object({ anyOf: z.array(z.unknown()) }).or(z.object({ oneOf: z.array(z.unknown()) })).transform(
    (value) => ("anyOf" in value ? value.anyOf : value.oneOf),
  ).parse(schema);
}

describe("planner request", () => {
  const body = requestShape.parse(JSON.parse(buildRequest({ sentence: SENTENCE, addressBook: BOOK }).body));

  it("asks Groq's gpt-oss-120b at temperature 0 with a strict JSON schema", () => {
    expect(body.model).toBe("openai/gpt-oss-120b");
    expect(body.temperature).toBe(0);
    expect(body.response_format).toMatchObject({ type: "json_schema", json_schema: { strict: true } });
  });

  it("gives the model only the sentence and the address book", () => {
    const user = body.messages.find((message) => message.role === "user");
    expect(Object.keys(JSON.parse(user?.content ?? "{}") as object)).toEqual(["sentence", "addressBook"]);
    expect(body.messages.map((message) => message.role)).toEqual(["system", "user"]);
  });

  it("tells the model no limit values, chain IDs or contract addresses", () => {
    expect(SYSTEM_PROMPT).not.toMatch(/0x[0-9a-fA-F]{6,}/);
    expect(SYSTEM_PROMPT).not.toMatch(/\b(84532|1301|8453|130)\b/);
    expect(SYSTEM_PROMPT).not.toMatch(/\b\d[\d,]*\s*USDC\b/);
    expect(SYSTEM_PROMPT).not.toMatch(/default|maximum|minimum interval/i);
  });

  it("hashes the same input to the same prompt hash, and a different sentence to another", () => {
    const first = buildRequest({ sentence: SENTENCE, addressBook: BOOK }).promptHash;
    expect(buildRequest({ sentence: SENTENCE, addressBook: BOOK }).promptHash).toBe(first);
    expect(buildRequest({ sentence: `${SENTENCE} `, addressBook: BOOK }).promptHash).not.toBe(first);
  });

  it("offers the model the same fields as the verifier's strict schema, branch by branch", () => {
    const verifier = branches(z.toJSONSchema(plannerOutputSchema));
    expect([PLAN_BRANCH, REFUSAL_BRANCH].map(propertyKeys)).toEqual(verifier.map(propertyKeys));
  });
});

describe("planner config", () => {
  it("refuses to run without GROQ_API_KEY", () => {
    expect(readPlannerConfig({})).toEqual({ ok: false, missing: "GROQ_API_KEY" });
    expect(readPlannerConfig({ GROQ_API_KEY: "  " })).toEqual({ ok: false, missing: "GROQ_API_KEY" });
  });

  it("reads the key from the server environment it is given", () => {
    expect(readPlannerConfig({ GROQ_API_KEY: "gsk_x" })).toEqual({ ok: true, config: { apiKey: "gsk_x" } });
  });
});
