import { getAddress, isAddress, isAddressEqual, isHex, recoverMessageAddress, type Address } from "viem";
import { z } from "zod";
import { BOT_LIMITS } from "./limits.ts";
import { isLinkCode, linkMessage, newLinkCode } from "./linkMessage.ts";
import type { Sql } from "./sql.ts";

export type LinkError = "BAD_REQUEST" | "CODE_UNKNOWN" | "CODE_EXPIRED" | "CODE_USED" | "WRONG_SIGNER" | "BAD_SIGNATURE";

export type LinkResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly code: LinkError; readonly message: string };

const EOA_ONLY = "Only ordinary wallets (EOAs) can link. Smart-contract wallets are not supported.";

export const LINK_ERROR_TEXT: Readonly<Record<LinkError, string>> = {
  BAD_REQUEST: "The request was not understood. Nothing was linked.",
  CODE_UNKNOWN: "This link code is not known. Start again. Nothing was linked.",
  CODE_EXPIRED: "This link code has expired. Start again. Nothing was linked.",
  CODE_USED: "This link code was already used. Start again. Nothing was linked.",
  WRONG_SIGNER: `The signature is not from the wallet in the message. ${EOA_ONLY} Nothing was linked.`,
  BAD_SIGNATURE: `The signature could not be checked. ${EOA_ONLY} Nothing was linked.`,
};

function fail<T>(code: LinkError): LinkResult<T> {
  return { ok: false, code, message: LINK_ERROR_TEXT[code] };
}

const startSchema = z.strictObject({ wallet: z.string().refine((value) => isAddress(value, { strict: false })) });
const verifySchema = z.strictObject({ code: z.string().refine(isLinkCode), signature: z.string().refine((value) => isHex(value)) });
const statusSchema = z.strictObject({ code: z.string().refine(isLinkCode) });
const codeRow = z.object({ wallet: z.string(), expires_at: z.number(), verified_at: z.number().nullable(), linked_at: z.number().nullable() });

export interface LinkStart {
  readonly code: string;
  readonly message: string;
  readonly expiresAt: number;
}

export async function startLink(sql: Sql, body: unknown, nowSeconds: number, random: (bytes: Uint8Array<ArrayBuffer>) => void): Promise<LinkResult<LinkStart>> {
  const parsed = startSchema.safeParse(body);
  if (!parsed.success) return fail("BAD_REQUEST");
  const wallet: Address = getAddress(parsed.data.wallet);
  const code = newLinkCode(random);
  const expiresAt = nowSeconds + BOT_LIMITS.LINK_CODE_TTL_SECONDS;
  await sql.batch([{ sql: "INSERT INTO link_codes (code, wallet, expires_at) VALUES (?, ?, ?)", params: [code, wallet, expiresAt] }]);
  return { ok: true, value: { code, message: linkMessage(wallet, code, expiresAt), expiresAt } };
}

async function codeOf(sql: Sql, code: string) {
  const rows = await sql.all("SELECT wallet, expires_at, verified_at, linked_at FROM link_codes WHERE code = ?", [code]);
  const row = rows[0];
  return row === undefined ? null : codeRow.parse(row);
}

export async function verifyLink(sql: Sql, body: unknown, nowSeconds: number, botUsername: string): Promise<LinkResult<{ readonly botUrl: string }>> {
  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) return fail("BAD_REQUEST");
  const { code } = parsed.data;
  const row = await codeOf(sql, code);
  if (row === null) return fail("CODE_UNKNOWN");
  if (row.verified_at !== null || row.linked_at !== null) return fail("CODE_USED");
  if (nowSeconds >= row.expires_at) return fail("CODE_EXPIRED");
  const wallet = getAddress(row.wallet);
  let signer: Address;
  try {
    signer = await recoverMessageAddress({ message: linkMessage(wallet, code, row.expires_at), signature: parsed.data.signature });
  } catch {
    return fail("BAD_SIGNATURE");
  }
  if (!isAddressEqual(signer, wallet)) return fail("WRONG_SIGNER");
  await sql.batch([{ sql: "UPDATE link_codes SET verified_at = ? WHERE code = ? AND verified_at IS NULL", params: [nowSeconds, code] }]);
  return { ok: true, value: { botUrl: `https://t.me/${botUsername}?start=${code}` } };
}

export type LinkState = "waiting" | "linked" | "expired" | "unknown";

export async function linkStatus(sql: Sql, body: unknown, nowSeconds: number): Promise<LinkResult<{ readonly state: LinkState }>> {
  const parsed = statusSchema.safeParse(body);
  if (!parsed.success) return fail("BAD_REQUEST");
  const row = await codeOf(sql, parsed.data.code);
  const state: LinkState = row === null ? "unknown" : row.linked_at !== null ? "linked" : nowSeconds >= row.expires_at ? "expired" : "waiting";
  return { ok: true, value: { state } };
}

export async function claimCode(sql: Sql, code: string, chatId: number, nowSeconds: number): Promise<Address | null> {
  if (!isLinkCode(code)) return null;
  const row = await codeOf(sql, code);
  if (row === null || row.verified_at === null || row.linked_at !== null || nowSeconds >= row.expires_at) return null;
  const wallet = getAddress(row.wallet);
  await sql.batch([
    { sql: "UPDATE link_codes SET linked_at = ? WHERE code = ? AND linked_at IS NULL", params: [nowSeconds, code] },
    { sql: "INSERT INTO links (wallet, chat_id, linked_at) VALUES (?, ?, ?) ON CONFLICT (wallet) DO UPDATE SET chat_id = excluded.chat_id, linked_at = excluded.linked_at", params: [wallet, chatId, nowSeconds] },
  ]);
  return wallet;
}

export async function unlinkChat(sql: Sql, chatId: number): Promise<number> {
  const rows = await sql.all("DELETE FROM links WHERE chat_id = ? RETURNING wallet", [chatId]);
  return rows.length;
}
