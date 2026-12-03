import { z } from "zod";

export const MODEL_REFUSAL_REASONS = [
  "UNSUPPORTED_TRIGGER",
  "UNSUPPORTED_ACTION",
  "NEEDS_SWAP",
  "NEEDS_BRIDGE",
  "AMBIGUOUS",
  "NOT_AN_AUTOMATION",
  "OTHER",
] as const;

export type ModelRefusalReason = (typeof MODEL_REFUSAL_REASONS)[number];

const MAX_DECIMAL_CHARS = 80;
const MAX_NAME_CHARS = 64;
const MAX_LABEL_CHARS = 40;
const MAX_EXPLANATION_CHARS = 200;

const decimalText = z.string().max(MAX_DECIMAL_CHARS);
const nameText = z.string().max(MAX_NAME_CHARS);
const recipientText = z.string().max(MAX_DECIMAL_CHARS);
const integer = z.number().int();

const tokenReceived = z.strictObject({
  type: z.literal("token_received"),
  network: nameText,
  token: nameText,
  minAmount: decimalText.nullable(),
});

const nftSent = z.strictObject({
  type: z.literal("nft_sent"),
  network: nameText,
  contract: recipientText,
});

const approvalGiven = z.strictObject({
  type: z.literal("approval_given"),
  network: nameText,
  token: nameText,
  minAmount: decimalText.nullable(),
});

const schedule = z.strictObject({
  type: z.literal("schedule"),
  everySeconds: integer,
});

const sendPercent = z.strictObject({
  type: z.literal("send_percent"),
  network: nameText,
  token: nameText,
  percentBps: integer,
  recipient: recipientText,
});

const sendFixed = z.strictObject({
  type: z.literal("send_fixed"),
  network: nameText,
  token: nameText,
  amount: decimalText,
  recipient: recipientText,
});

const notify = z.strictObject({
  type: z.literal("notify"),
  network: nameText,
  label: z.string().max(MAX_LABEL_CHARS),
});

const limits = z.strictObject({
  perRun: decimalText.nullable(),
  perDay: decimalText.nullable(),
  expiresInDays: integer.nullable(),
  maxRuns: integer.nullable(),
});

const plan = z.strictObject({
  kind: z.literal("plan"),
  trigger: z.discriminatedUnion("type", [tokenReceived, schedule, nftSent, approvalGiven]),
  action: z.discriminatedUnion("type", [sendPercent, sendFixed, notify]),
  limits,
});

const refusal = z.strictObject({
  kind: z.literal("refusal"),
  reason: z.enum(MODEL_REFUSAL_REASONS),
  explanation: z.string().max(MAX_EXPLANATION_CHARS),
});

export const planSchema = plan;

export const plannerOutputSchema = z.discriminatedUnion("kind", [plan, refusal]);

export type PlannerOutput = z.infer<typeof plannerOutputSchema>;
export type Plan = Extract<PlannerOutput, { kind: "plan" }>;
export type PlanTrigger = Plan["trigger"];
export type PlanAction = Plan["action"];
export type PlanLimits = Plan["limits"];
export type WatchTrigger = Extract<PlanTrigger, { type: "nft_sent" | "approval_given" }>;

export function isWatchTrigger(trigger: PlanTrigger): trigger is WatchTrigger {
  return trigger.type === "nft_sent" || trigger.type === "approval_given";
}
