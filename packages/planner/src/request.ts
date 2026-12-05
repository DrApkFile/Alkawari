import { createHash } from "node:crypto";
import {
  PLANNER_MAX_COMPLETION_TOKENS,
  PLANNER_MODEL,
  PLANNER_REASONING_EFFORT,
  PLANNER_TEMPERATURE,
  RESPONSE_SCHEMA_NAME,
} from "./constants.ts";
import { SYSTEM_PROMPT, systemPromptFor, userMessage, type PlannerInput } from "./prompt.ts";
import { PLANNER_RESPONSE_SCHEMA } from "./responseSchema.ts";

export function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export interface PlannerRequest {
  readonly body: string;
  readonly promptHash: string;
  readonly systemPromptHash: string;
}

export interface PlannerProfile {
  readonly systemPrompt: string;
  readonly responseSchema: Readonly<Record<string, unknown>>;
  readonly schemaName: string;
  readonly message?: (input: PlannerInput) => string;
}

export const SYSTEM_PROMPT_HASH = sha256(SYSTEM_PROMPT);
export const RESPONSE_SCHEMA_HASH = sha256(JSON.stringify(PLANNER_RESPONSE_SCHEMA));

export function buildRequest(input: PlannerInput, profile?: PlannerProfile): PlannerRequest {
  const system = profile?.systemPrompt ?? systemPromptFor(input);
  const body = JSON.stringify({
    model: PLANNER_MODEL,
    temperature: PLANNER_TEMPERATURE,
    reasoning_effort: PLANNER_REASONING_EFFORT,
    include_reasoning: false,
    max_completion_tokens: PLANNER_MAX_COMPLETION_TOKENS,
    messages: [
      { role: "system", content: system },
      { role: "user", content: profile?.message === undefined ? userMessage(input) : profile.message(input) },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: profile?.schemaName ?? RESPONSE_SCHEMA_NAME, strict: true, schema: profile?.responseSchema ?? PLANNER_RESPONSE_SCHEMA },
    },
  });
  return { body, promptHash: sha256(body), systemPromptHash: sha256(system) };
}
