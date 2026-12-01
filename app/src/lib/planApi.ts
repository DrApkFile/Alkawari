import { isAddress, isHex, type Address, type Hex } from "viem";
import { z } from "zod";
import { MODEL_REFUSAL_REASONS, PLANNER_CODES, VERIFIER_CODES, planSchema } from "@alkawari/core";
import { MAX_ENTRIES, MAX_LABEL_CHARS } from "./addressBook.ts";

export const MAX_SENTENCE_CHARS = 1_000;
export const NEW_ADDRESS_PREFIX = "NEW ADDRESS:";

const hex = z.custom<Hex>((value) => isHex(value, { strict: true }), "not hex");
const address = z.custom<Address>((value) => typeof value === "string" && isAddress(value, { strict: true }), "not a checksummed address");
const uint = z.string().regex(/^(0|[1-9]\d*)$/);
const nextAction = z.enum(["rephrase", "edit_fields", "pick_recipient", "contact_support", "wait_and_retry"]);

export const planRequestSchema = z.strictObject({
  sentence: z.string().trim().min(1).max(MAX_SENTENCE_CHARS),
  connectedAddress: address,
  addressBook: z.array(z.strictObject({ label: z.string().min(1).max(MAX_LABEL_CHARS), address: z.string() })).max(MAX_ENTRIES),
  currentRule: planSchema.optional(),
});

export type PlanRequest = z.infer<typeof planRequestSchema>;

const txSchema = z.strictObject({ chainId: z.number().int(), to: address, data: hex });

const limitSource = z.enum(["user", "default", "none"]);

export const signingNotesSchema = z.strictObject({
  limitsSource: z.strictObject({ perRun: limitSource, perDay: limitSource, expiry: limitSource, maxRuns: limitSource }),
  approvalDays: uint,
});

export type SigningNotesWire = z.infer<typeof signingNotesSchema>;

export const verifiedResponseSchema = z.strictObject({
  status: z.literal("verified"),
  summary: z.string().min(1),
  newAddressWarnings: z.array(z.string()),
  owner: address,
  actionChainId: z.number().int(),
  actionChainName: z.string(),
  executor: address,
  now: uint,
  approval: z.strictObject({ token: address, amount: uint, symbol: z.string(), decimals: z.number().int() }).nullable(),
  approve: txSchema.nullable(),
  createRule: txSchema,
  notes: signingNotesSchema,
  aiSaid: z.string().nullable(),
});

export const refusedResponseSchema = z.strictObject({
  status: z.literal("refused"),
  code: z.enum(VERIFIER_CODES),
  message: z.string(),
  nextAction,
  field: z.string(),
  modelReason: z.enum(MODEL_REFUSAL_REASONS).nullable(),
  aiSaid: z.string().nullable(),
});

export const errorResponseSchema = z.strictObject({
  status: z.literal("error"),
  code: z.union([z.enum(PLANNER_CODES), z.literal("REQUEST_INVALID"), z.literal("CHAIN_TIME_UNAVAILABLE")]),
  message: z.string(),
  retryable: z.boolean(),
  nextAction,
});

export const planResponseSchema = z.discriminatedUnion("status", [verifiedResponseSchema, refusedResponseSchema, errorResponseSchema]);

export type VerifiedResponse = z.infer<typeof verifiedResponseSchema>;
export type RefusedResponse = z.infer<typeof refusedResponseSchema>;
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
export type PlanResponse = z.infer<typeof planResponseSchema>;

export function newAddressWarnings(summary: string): string[] {
  return summary.split("\n").filter((line) => line.startsWith(NEW_ADDRESS_PREFIX));
}

export type ClientPlanResult = { readonly ok: true; readonly response: PlanResponse } | { readonly ok: false; readonly message: string };

export async function requestPlan(request: PlanRequest, fetcher: typeof fetch): Promise<ClientPlanResult> {
  let raw: unknown;
  try {
    const reply = await fetcher("/api/plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request) });
    raw = await reply.json();
  } catch {
    return { ok: false, message: "Could not reach the Alkawari server. Nothing was created and no funds moved." };
  }
  const parsed = planResponseSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, message: "The server's answer was not in the expected format. Nothing was created and no funds moved." };
  return { ok: true, response: parsed.data };
}
