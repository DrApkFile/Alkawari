import { z } from "zod";

const network = z.enum(["base", "unichain"]);
const decimal = z.string().regex(/^\d+(\.\d{1,6})?$/);

export const expectedRecipient = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("self") }),
  z.strictObject({ kind: z.literal("address_book"), label: z.string() }),
  z.strictObject({ kind: z.literal("typed"), address: z.string().regex(/^0x[0-9a-fA-F]{40}$/) }),
]);
export type ExpectedRecipient = z.infer<typeof expectedRecipient>;

export const syntheticTriggerSpec = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("payment"), amount: decimal }),
  z.strictObject({ kind: z.literal("schedule") }),
]);

export const oracleSpecV2 = z.strictObject({
  expectedTrigger: z.enum(["token_received", "schedule"]),
  expectedAction: z.enum(["send_percent", "send_fixed"]),
  triggerNetwork: network.nullable(),
  actionNetwork: network.nullable(),
  numbers: z.strictObject({
    minAmount: decimal.nullable(),
    everySeconds: z.number().int().positive().nullable(),
    percentBps: z.number().int().positive().nullable(),
    amount: decimal.nullable(),
  }),
  recipient: expectedRecipient.nullable(),
  syntheticTrigger: syntheticTriggerSpec,
  expectedSent: decimal.nullable(),
  readFromText: z.string(),
  plan: z.unknown(),
});
export type OracleSpecV2 = z.infer<typeof oracleSpecV2>;

const USDC_DECIMALS = 6;

export function usdcUnits(text: string): bigint {
  const [whole = "0", fraction = ""] = text.split(".");
  return BigInt(whole) * 10n ** BigInt(USDC_DECIMALS) + BigInt(fraction.padEnd(USDC_DECIMALS, "0"));
}
