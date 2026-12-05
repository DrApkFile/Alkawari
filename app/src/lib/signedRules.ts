import { isHex, type Hex } from "viem";
import { z } from "zod";
import { browserStore, type KeyValueStore } from "./addressBook.ts";
import { LEGACY_DEPLOYMENT } from "./chains.ts";
import { signingNotesSchema } from "./planApi.ts";

export const SIGNED_RULES_KEY = "alkawari.signedRules.v1";
const MAX_SIGNED = 50;

const uint = z.string().regex(/^(0|[1-9]\d*)$/);
const hex = z.custom<Hex>((value) => isHex(value, { strict: true }), "not hex");

export const signedRecordSchema = z.strictObject({
  deployment: z.number().int().positive().optional(),
  chainId: z.number().int(),
  ruleId: uint,
  summary: z.string().min(1),
  createRuleData: hex,
  notes: signingNotesSchema,
  createTxHash: hex,
  createdBlock: uint,
});

const listSchema = z.array(signedRecordSchema).max(MAX_SIGNED);

export type SignedRecord = z.infer<typeof signedRecordSchema>;

export type SignedRead = { readonly ok: true; readonly records: readonly SignedRecord[] } | { readonly ok: false };

export function readSigned(store: KeyValueStore | null): SignedRead {
  if (store === null) return { ok: false };
  try {
    const text = store.getItem(SIGNED_RULES_KEY);
    if (text === null) return { ok: true, records: [] };
    const parsed = listSchema.safeParse(JSON.parse(text));
    return parsed.success ? { ok: true, records: parsed.data } : { ok: false };
  } catch {
    return { ok: false };
  }
}

export function deploymentOfRecord(record: { readonly deployment?: number | undefined }): number {
  return record.deployment ?? LEGACY_DEPLOYMENT;
}

function sameRule(a: SignedRecord, b: SignedRecord): boolean {
  return deploymentOfRecord(a) === deploymentOfRecord(b) && a.chainId === b.chainId && a.ruleId === b.ruleId;
}

export function findSigned(store: KeyValueStore | null, deployment: number, chainId: number, ruleId: bigint): SignedRecord | null | "unreadable" {
  const read = readSigned(store);
  if (!read.ok) return "unreadable";
  return read.records.find((record) => deploymentOfRecord(record) === deployment && record.chainId === chainId && record.ruleId === ruleId.toString()) ?? null;
}

export function rememberSigned(store: KeyValueStore | null, record: SignedRecord): boolean {
  const read = readSigned(store);
  if (store === null || !read.ok) return false;
  const others = read.records.filter((item) => !sameRule(item, record));
  try {
    store.setItem(SIGNED_RULES_KEY, JSON.stringify([record, ...others].slice(0, MAX_SIGNED)));
    return true;
  } catch {
    return false;
  }
}

export function signedStore(): KeyValueStore | null {
  return browserStore();
}
