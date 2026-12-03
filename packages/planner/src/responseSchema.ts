import { MODEL_REFUSAL_REASONS } from "@alkawari/core";

type JsonSchema = Readonly<Record<string, unknown>>;

const NETWORKS = ["base", "unichain"] as const;
const TOKENS = ["USDC"] as const;

function object(properties: Readonly<Record<string, JsonSchema>>): JsonSchema {
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: false };
}

function tag(value: string): JsonSchema {
  return { type: "string", enum: [value] };
}

const text: JsonSchema = { type: "string" };
const nullableText: JsonSchema = { type: ["string", "null"] };
const integer: JsonSchema = { type: "integer" };
const nullableInteger: JsonSchema = { type: ["integer", "null"] };
const network: JsonSchema = { type: "string", enum: NETWORKS };
const token: JsonSchema = { type: "string", enum: TOKENS };

const trigger: JsonSchema = {
  anyOf: [
    object({ type: tag("token_received"), network, token, minAmount: nullableText }),
    object({ type: tag("schedule"), everySeconds: integer }),
    object({ type: tag("nft_sent"), network, contract: text }),
    object({ type: tag("approval_given"), network, token, minAmount: nullableText }),
  ],
};

const action: JsonSchema = {
  anyOf: [
    object({ type: tag("send_percent"), network, token, percentBps: integer, recipient: text }),
    object({ type: tag("send_fixed"), network, token, amount: text, recipient: text }),
    object({ type: tag("notify"), network, label: text }),
  ],
};

const limits = object({ perRun: nullableText, perDay: nullableText, expiresInDays: nullableInteger, maxRuns: nullableInteger });

export const PLAN_BRANCH = object({ kind: tag("plan"), trigger, action, limits });

export const REFUSAL_BRANCH = object({
  kind: tag("refusal"),
  reason: { type: "string", enum: MODEL_REFUSAL_REASONS },
  explanation: text,
});

export const ENVELOPE_KEY = "answer";

export const PLANNER_RESPONSE_SCHEMA: JsonSchema = object({ [ENVELOPE_KEY]: { anyOf: [PLAN_BRANCH, REFUSAL_BRANCH] } });
