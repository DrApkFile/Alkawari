import { getAddress, isAddress, type Address } from "viem";
import type { PlanAction } from "../schema/plan.ts";
import { protectedAddresses, type Registry } from "../registry.ts";
import { ZERO_ADDRESS } from "../solidity.ts";
import type { AddressBookEntry, RecipientSource } from "../types.ts";
import { pass, refuse, type Checked } from "./result.ts";

const BOOK_PREFIX = "book:";
const ADDRESS_IN_TEXT = /(?<![0-9a-fA-Fx])0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/g;
const FIELD = "action.recipient";

export interface ResolvedRecipient {
  readonly address: Address;
  readonly source: RecipientSource;
}

export interface RecipientInputs {
  readonly userText: string;
  readonly owner: Address;
  readonly addressBook: readonly AddressBookEntry[];
  readonly registry: Registry;
}

export function addressesInText(text: string): ReadonlySet<string> {
  return new Set(Array.from(text.matchAll(ADDRESS_IN_TEXT), (match) => match[0].toLowerCase()));
}

function fromBook(label: string, book: readonly AddressBookEntry[]): Checked<ResolvedRecipient> {
  const wanted = label.toLowerCase();
  const matches = book.filter((entry) => entry.label.toLowerCase() === wanted);
  const only = matches[0];
  if (matches.length !== 1 || only === undefined) return refuse("RECIPIENT_NOT_FROM_USER", FIELD);
  if (!isAddress(only.address, { strict: true })) return refuse("RECIPIENT_INVALID", FIELD);
  return pass({ address: getAddress(only.address), source: { kind: "address_book", label: only.label } });
}

export function recipientSourceOf(address: Address, owner: Address, book: readonly AddressBookEntry[]): RecipientSource {
  if (address === owner) return { kind: "self" };
  const entry = book.find((candidate) => candidate.address.toLowerCase() === address.toLowerCase());
  return entry === undefined ? { kind: "user_text" } : { kind: "address_book", label: entry.label };
}

function fromText(text: string, inputs: RecipientInputs): Checked<ResolvedRecipient> {
  if (!/^0x[0-9a-fA-F]{40}$/.test(text)) return refuse("RECIPIENT_INVALID", FIELD);
  if (!addressesInText(inputs.userText).has(text.toLowerCase())) return refuse("RECIPIENT_NOT_FROM_USER", FIELD);
  if (!isAddress(text, { strict: true })) return refuse("RECIPIENT_INVALID", FIELD);
  const address = getAddress(text);
  return pass({ address, source: recipientSourceOf(address, inputs.owner, inputs.addressBook) });
}

function choose(text: string, inputs: RecipientInputs): Checked<ResolvedRecipient> {
  if (text === "self") return pass({ address: inputs.owner, source: { kind: "self" } });
  if (text.startsWith(BOOK_PREFIX)) return fromBook(text.slice(BOOK_PREFIX.length), inputs.addressBook);
  return fromText(text, inputs);
}

export function resolveRecipient(action: PlanAction, inputs: RecipientInputs): Checked<ResolvedRecipient> {
  if (action.type === "notify") return pass({ address: ZERO_ADDRESS, source: { kind: "none" } });
  const chosen = choose(action.recipient, inputs);
  if (!chosen.ok) return chosen;
  const lower = chosen.value.address.toLowerCase();
  if (lower === ZERO_ADDRESS || protectedAddresses(inputs.registry).has(lower)) return refuse("RECIPIENT_INVALID", FIELD);
  return chosen;
}
