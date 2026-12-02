import { z } from "zod";
import type { KeyValueStore } from "../addressBook.ts";
import { plannerRecordSchema, RECORD_UNKNOWN_SAVED_EARLIER, verifiedResponseSchema } from "../planApi.ts";

export const PENDING_CHANGES_KEY = "alkawari.pendingChanges.v1";
const MAX_PENDING = 20;

const uint = z.string().regex(/^(0|[1-9]\d*)$/);

export const pendingChangeSchema = z.strictObject({
  chainId: z.number().int(),
  oldRuleId: uint,
  startAt: uint,
  plan: verifiedResponseSchema.extend({ plannerRecord: plannerRecordSchema.default(RECORD_UNKNOWN_SAVED_EARLIER) }),
});

const listSchema = z.array(pendingChangeSchema).max(MAX_PENDING);

export type PendingChange = z.infer<typeof pendingChangeSchema>;

function readAll(store: KeyValueStore): PendingChange[] | null {
  try {
    const text = store.getItem(PENDING_CHANGES_KEY);
    if (text === null) return [];
    const parsed = listSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function findPending(store: KeyValueStore | null, chainId: number, oldRuleId: bigint): PendingChange | null | "unreadable" {
  if (store === null) return "unreadable";
  const all = readAll(store);
  if (all === null) return "unreadable";
  return all.find((item) => item.chainId === chainId && item.oldRuleId === oldRuleId.toString()) ?? null;
}

function write(store: KeyValueStore | null, change: (all: PendingChange[]) => PendingChange[]): boolean {
  if (store === null) return false;
  const all = readAll(store);
  if (all === null) return false;
  try {
    store.setItem(PENDING_CHANGES_KEY, JSON.stringify(change(all).slice(0, MAX_PENDING)));
    return true;
  } catch {
    return false;
  }
}

const same = (a: PendingChange, chainId: number, oldRuleId: string) => a.chainId === chainId && a.oldRuleId === oldRuleId;

export function savePending(store: KeyValueStore | null, pending: PendingChange): boolean {
  return write(store, (all) => [pending, ...all.filter((item) => !same(item, pending.chainId, pending.oldRuleId))]);
}

export function clearPending(store: KeyValueStore | null, chainId: number, oldRuleId: bigint): boolean {
  return write(store, (all) => all.filter((item) => !same(item, chainId, oldRuleId.toString())));
}

export function isDue(pending: PendingChange, chainNow: bigint): boolean {
  return chainNow >= BigInt(pending.startAt);
}
