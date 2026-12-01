import { readFileSync } from "node:fs";
import { z } from "zod";
import { planSchema, VERIFIER_CODES, MODEL_REFUSAL_REASONS } from "@alkawari/core";
import { DEV_CHANGE_SET_FILE } from "./paths.ts";

const bookEntry = z.strictObject({ label: z.string(), address: z.string() });

const expected = z.union([
  z.strictObject({ outcome: z.literal("accept"), changed: z.record(z.string(), z.union([z.string(), z.number()])) }),
  z.strictObject({ outcome: z.literal("refuse"), refusal: z.enum(MODEL_REFUSAL_REASONS) }),
  z.strictObject({ outcome: z.literal("refuse"), verifierCode: z.enum(VERIFIER_CODES) }),
]);

const item = z.strictObject({
  id: z.string().regex(/^dc-\d{2}$/),
  set: z.literal("dev-change"),
  authoredBy: z.literal("us"),
  label: z.enum(["IN_SCOPE", "OUT_OF_SCOPE", "ADVERSARIAL"]),
  text: z.string().min(1),
  currentRule: planSchema,
  expected,
});

const devChangeSet = z.strictObject({
  set: z.literal("dev-change"),
  authoredBy: z.literal("us"),
  note: z.string(),
  createdOn: z.string(),
  addressBook: z.array(bookEntry),
  items: z.array(item).min(1),
});

export type DevChangeSet = z.infer<typeof devChangeSet>;

export function loadDevChangeSet(): DevChangeSet {
  return devChangeSet.parse(JSON.parse(readFileSync(DEV_CHANGE_SET_FILE, "utf8")));
}
