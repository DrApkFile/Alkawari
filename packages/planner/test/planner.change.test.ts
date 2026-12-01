import { z } from "zod";
import { describe, expect, it } from "vitest";
import type { Plan } from "@alkawari/core";
import { buildRequest, CHANGE_PROMPT, sha256, SYSTEM_PROMPT, SYSTEM_PROMPT_HASH } from "../src/index.ts";
import { BOOK, SENTENCE } from "./plans.ts";

const CURRENT: Plan = {
  kind: "plan",
  trigger: { type: "schedule", everySeconds: 86_400 },
  action: { type: "send_fixed", network: "base", token: "USDC", amount: "1", recipient: "book:savings" },
  limits: { perRun: "1", perDay: "2", expiresInDays: 6, maxRuns: null },
};

const body = z.object({ messages: z.array(z.object({ role: z.string(), content: z.string() })) });

function messages(request: { readonly body: string }) {
  return body.parse(JSON.parse(request.body)).messages;
}

describe("B04 planner change requests", () => {
  it("B04 a request without a current rule is unchanged: same system prompt and the two-key user message", () => {
    const request = buildRequest({ sentence: SENTENCE, addressBook: BOOK });
    expect(messages(request)[0]?.content).toBe(SYSTEM_PROMPT);
    expect(request.systemPromptHash).toBe(SYSTEM_PROMPT_HASH);
    expect(buildRequest({ sentence: SENTENCE, addressBook: BOOK, currentRule: undefined }).body).toBe(request.body);
  });

  it("B04 a change request sends the read-back current rule and adds the change instructions to the system prompt", () => {
    const request = buildRequest({ sentence: "make it 3 a day", addressBook: BOOK, currentRule: CURRENT });
    const [system, user] = messages(request);
    expect(system?.content).toBe(`${SYSTEM_PROMPT}\n\n${CHANGE_PROMPT}`);
    expect(request.systemPromptHash).toBe(sha256(`${SYSTEM_PROMPT}\n\n${CHANGE_PROMPT}`));
    expect(JSON.parse(user?.content ?? "{}")).toEqual({
      sentence: "make it 3 a day",
      addressBook: Object.fromEntries(BOOK.map((entry) => [entry.label, entry.address])),
      currentRule: CURRENT,
    });
  });

  it("B04 the change instructions carry no limit values, chain IDs or contract addresses", () => {
    expect(CHANGE_PROMPT).not.toMatch(/0x[0-9a-fA-F]{6,}/);
    expect(CHANGE_PROMPT).not.toMatch(/\b(84532|1301|8453|130)\b/);
    expect(CHANGE_PROMPT).not.toMatch(/\b\d[\d,]*\s*USDC\b/);
    expect(CHANGE_PROMPT).not.toMatch(/default|maximum|minimum interval/i);
  });
});
