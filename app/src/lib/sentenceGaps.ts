import type { AddressBookEntry } from "@alkawari/core";
import { TESTNET_REGISTRY } from "@alkawari/core";

export type Detail = "token" | "chain" | "recipient" | "amount";

export interface Gaps {
  readonly missing: readonly Detail[];
  readonly corrections: readonly string[];
}

export const DEFAULT_AMOUNT = "10%";
export const MAX_CORRECTIONS = 3;

const ADDRESS = /0x[0-9a-fA-F]{40}/;
const PERCENT = /\b\d+(?:\.\d+)?\s*(?:%|percent\b)/i;

const TOKENS: readonly string[] = [...new Set(TESTNET_REGISTRY.chains.flatMap((chain) => chain.tokens.map((token) => token.symbol)))];
const CHAIN_WORDS: readonly string[] = TESTNET_REGISTRY.chains.map((chain) => chain.name.split(" ")[0] ?? chain.name);

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function word(text: string): RegExp {
  return new RegExp(`(?<![\\w-])${escape(text)}(?![\\w-])`, "i");
}

function firstMatch(sentence: string, options: readonly string[]): string | null {
  return options.find((option) => word(option).test(sentence)) ?? null;
}

function fixedAmount(sentence: string): string | null {
  const tokens = TOKENS.map(escape).join("|");
  const match = new RegExp(`\\b(\\d+(?:\\.\\d+)?)\\s*(${tokens})\\b|\\$\\s*(\\d+(?:\\.\\d+)?)`, "i").exec(sentence);
  if (match === null) return null;
  return `${match[1] ?? match[3] ?? ""} ${(match[2] ?? TOKENS[0] ?? "").toUpperCase()}`;
}

function amountOf(sentence: string): string | null {
  const percent = PERCENT.exec(sentence);
  if (percent !== null) return percent[0].replace(/\s*percent$/i, "%").replace(/\s+%/, "%");
  return fixedAmount(sentence);
}

function recipientOf(sentence: string, book: readonly AddressBookEntry[]): string | null {
  const address = ADDRESS.exec(sentence);
  if (address !== null) return address[0];
  const entry = book.find((item) => word(item.label).test(sentence));
  return entry === undefined ? null : `my ${entry.label}`;
}

export function sentenceGaps(sentence: string, book: readonly AddressBookEntry[]): Gaps {
  const token = firstMatch(sentence, TOKENS);
  const chain = firstMatch(sentence, CHAIN_WORDS);
  const recipient = recipientOf(sentence, book);
  const amount = amountOf(sentence);
  const missing: Detail[] = [];
  if (token === null) missing.push("token");
  if (chain === null) missing.push("chain");
  if (recipient === null) missing.push("recipient");
  if (amount === null) missing.push("amount");
  const recipients = recipient !== null ? [recipient] : book.slice(0, MAX_CORRECTIONS).map((item) => `my ${item.label}`);
  const chains = chain !== null ? [chain] : CHAIN_WORDS;
  const useToken = token?.toUpperCase() ?? TOKENS[0] ?? "";
  const send = amount ?? DEFAULT_AMOUNT;
  const corrections = chains.flatMap((name) => recipients.map((who) => `When I get ${useToken} on ${name}, send ${send} to ${who}`));
  const fresh = [...new Set(corrections)].filter((text) => text.toLowerCase() !== sentence.trim().toLowerCase());
  return { missing, corrections: missing.length === 0 ? [] : fresh.slice(0, MAX_CORRECTIONS) };
}
