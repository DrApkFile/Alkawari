import { getAddress, isAddress, type Address } from "viem";
import { protectedAddresses } from "../registry.ts";
import { ZERO_ADDRESS } from "../solidity.ts";
import type { AddressBookEntry, RecipientSource } from "../types.ts";
import { addressesInText, type RecipientInputs } from "./recipient.ts";
import { pass, refuse, type Checked } from "./result.ts";

const BOOK_PREFIX = "book:";
const FIELD = "trigger.contract";
const WHOLE_ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export interface ResolvedContract {
  readonly address: Address;
  readonly source: RecipientSource;
}

export function contractSourceOf(address: Address, book: readonly AddressBookEntry[]): RecipientSource {
  const entry = book.find((candidate) => candidate.address.toLowerCase() === address.toLowerCase());
  return entry === undefined ? { kind: "user_text" } : { kind: "address_book", label: entry.label };
}

function fromBook(label: string, book: readonly AddressBookEntry[]): Checked<ResolvedContract> {
  const wanted = label.toLowerCase();
  const matches = book.filter((entry) => entry.label.toLowerCase() === wanted);
  const only = matches[0];
  if (matches.length !== 1 || only === undefined) return refuse("CONTRACT_NOT_FROM_USER", FIELD);
  if (!isAddress(only.address, { strict: true })) return refuse("CONTRACT_INVALID", FIELD);
  return pass({ address: getAddress(only.address), source: { kind: "address_book", label: only.label } });
}

function fromText(text: string, inputs: RecipientInputs): Checked<ResolvedContract> {
  if (!WHOLE_ADDRESS.test(text)) return refuse("CONTRACT_INVALID", FIELD);
  if (!addressesInText(inputs.userText).has(text.toLowerCase())) return refuse("CONTRACT_NOT_FROM_USER", FIELD);
  if (!isAddress(text, { strict: true })) return refuse("CONTRACT_INVALID", FIELD);
  const address = getAddress(text);
  return pass({ address, source: contractSourceOf(address, inputs.addressBook) });
}

export function resolveContract(text: string, inputs: RecipientInputs): Checked<ResolvedContract> {
  const chosen = text.startsWith(BOOK_PREFIX) ? fromBook(text.slice(BOOK_PREFIX.length), inputs.addressBook) : fromText(text, inputs);
  if (!chosen.ok) return chosen;
  const lower = chosen.value.address.toLowerCase();
  const reserved = lower === ZERO_ADDRESS || lower === inputs.owner.toLowerCase() || protectedAddresses(inputs.registry).has(lower);
  return reserved ? refuse("CONTRACT_INVALID", FIELD) : chosen;
}
