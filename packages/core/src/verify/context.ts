import { getAddress, isAddress, type Address } from "viem";
import { z } from "zod";
import type { Registry } from "../registry.ts";
import type { AddressBookEntry, VerifyContext } from "../types.ts";
import { pass, refuse, type Checked } from "./result.ts";

const MAX_USER_TEXT_CHARS = 4000;
const MAX_BOOK_ENTRIES = 200;
const MAX_BOOK_LABEL_CHARS = 40;

const registryShape = z.custom<Registry>(
  (value) => typeof value === "object" && value !== null && "chains" in value && "environment" in value,
);

const contextSchema = z.strictObject({
  userText: z.string().max(MAX_USER_TEXT_CHARS),
  connectedAddress: z.string().refine((value) => isAddress(value, { strict: true })),
  addressBook: z
    .array(z.strictObject({ label: z.string().min(1).max(MAX_BOOK_LABEL_CHARS), address: z.string() }))
    .max(MAX_BOOK_ENTRIES),
  environment: z.enum(["testnet", "mainnet"]),
  now: z.bigint().nonnegative(),
  registry: registryShape,
});

export interface CheckedContext {
  readonly userText: string;
  readonly owner: Address;
  readonly addressBook: readonly AddressBookEntry[];
  readonly now: bigint;
  readonly registry: Registry;
}

export function checkContext(raw: VerifyContext): Checked<CheckedContext> {
  const parsed = contextSchema.safeParse(raw);
  if (!parsed.success) return refuse("CONTEXT_INVALID", "context");
  const registry = parsed.data.registry;
  if (parsed.data.environment !== "testnet" || registry.environment !== parsed.data.environment) {
    return refuse("CHAIN_UNSUPPORTED", "context.environment");
  }
  return pass({
    userText: parsed.data.userText,
    owner: getAddress(parsed.data.connectedAddress),
    addressBook: parsed.data.addressBook,
    now: parsed.data.now,
    registry,
  });
}
