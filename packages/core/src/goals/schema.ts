import { z } from "zod";
import { GOAL_LIMITS } from "./limits.ts";
import { TESTNET_LIMITS } from "../limits.ts";

const network = z.enum(["base", "unichain"]);
const amount = z.string().regex(/^(0|[1-9]\d*)(\.\d+)?$/);
const trigger = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("token_received"), network, minAmount: amount.nullable() }),
  z.strictObject({ type: z.literal("schedule"), everySeconds: z.number().int().positive() }),
]);
export const goalIntentSchema = z.strictObject({ label: z.string().min(1).max(GOAL_LIMITS.MAX_LABEL_BYTES), recipient: z.string().min(1), target: amount, repeatDays: z.number().int().positive().max(GOAL_LIMITS.MAX_INTERVAL_DAYS).nullable() });
export const goalModelSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("goals"), trigger, items: z.array(goalIntentSchema).min(1).max(GOAL_LIMITS.MAX_ITEMS) }),
  z.strictObject({ kind: z.literal("refusal"), reason: z.enum(["AMBIGUOUS", "UNSUPPORTED"]), explanation: z.string().max(200) }),
]);
export const goalSettingsSchema = z.strictObject({ network, perRun: amount, perDay: amount, walletPerDay: amount, protectedBalance: amount, expiresInDays: z.number().int().positive().max(Number(TESTNET_LIMITS.DEFAULT_EXPIRY_DAYS)) });
export type GoalSettings = z.infer<typeof goalSettingsSchema>;
export type GoalModel = Extract<z.infer<typeof goalModelSchema>, { kind: "goals" }>;
export type GoalIntent = z.infer<typeof goalIntentSchema>;
