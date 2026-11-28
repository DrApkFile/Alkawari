import { getAddress, isAddress } from "viem";
import { z } from "zod";
import type { AddressBookEntry } from "@alkawari/core";

export const ADDRESS_BOOK_KEY = "alkawari.addressBook.v1";
export const MAX_LABEL_CHARS = 40;
export const MAX_ENTRIES = 200;

const entrySchema = z.strictObject({
  label: z.string().trim().min(1).max(MAX_LABEL_CHARS),
  address: z.string().refine((value) => isAddress(value, { strict: false }), "not an address"),
});

const bookSchema = z.array(entrySchema).max(MAX_ENTRIES);

export type LoadResult =
  | { readonly ok: true; readonly book: readonly AddressBookEntry[] }
  | { readonly ok: false; readonly problem: "unreadable" | "invalid" | "unavailable" };

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function parseBook(text: string | null): LoadResult {
  if (text === null) return { ok: true, book: [] };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, problem: "unreadable" };
  }
  const parsed = bookSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, problem: "invalid" };
  return { ok: true, book: parsed.data.map((entry) => ({ label: entry.label, address: getAddress(entry.address) })) };
}

export function loadBook(store: KeyValueStore | null): LoadResult {
  if (store === null) return { ok: false, problem: "unavailable" };
  try {
    return parseBook(store.getItem(ADDRESS_BOOK_KEY));
  } catch {
    return { ok: false, problem: "unavailable" };
  }
}

export function saveBook(store: KeyValueStore | null, book: readonly AddressBookEntry[]): boolean {
  if (store === null) return false;
  try {
    store.setItem(ADDRESS_BOOK_KEY, JSON.stringify(book));
    return true;
  } catch {
    return false;
  }
}

export type EntryCheck = { readonly ok: true; readonly entry: AddressBookEntry } | { readonly ok: false; readonly message: string };

export function checkEntry(label: string, address: string, book: readonly AddressBookEntry[]): EntryCheck {
  const name = label.trim();
  if (name.length === 0) return { ok: false, message: "Give the entry a name." };
  if (name.length > MAX_LABEL_CHARS) return { ok: false, message: `Names can be at most ${MAX_LABEL_CHARS} characters.` };
  if (book.some((entry) => entry.label.toLowerCase() === name.toLowerCase())) return { ok: false, message: `"${name}" is already in your address book.` };
  if (book.length >= MAX_ENTRIES) return { ok: false, message: "Your address book is full." };
  const trimmed = address.trim();
  if (!isAddress(trimmed, { strict: false })) return { ok: false, message: "That is not a valid 0x address (40 hex characters)." };
  return { ok: true, entry: { label: name, address: getAddress(trimmed) } };
}

export function browserStore(): KeyValueStore | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
