import { getAddress, type Hex } from "viem";
import { z } from "zod";
import type { KeyValueStore } from "./addressBook.ts";
import { actionKey, type ActionTarget, type SubmittedRuleAction } from "./ruleActions.ts";

export const RULE_ACTIONS_KEY = "alkawari.ruleActions.v1";
const MAX_PENDING_ACTIONS = 64;
const schema = z.strictObject({
  key: z.string().min(1),
  action: z.enum(["pause", "resume", "cancel"]),
  hash: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
  account: z.string().regex(/^0x[0-9a-fA-F]{40}$/),
});
const list = z.array(schema).max(MAX_PENDING_ACTIONS);
type Stored = z.infer<typeof schema>;
export type PendingRead = { readonly kind: "found"; readonly submitted: SubmittedRuleAction } | { readonly kind: "empty" | "unavailable" };

function read(store: KeyValueStore | null): Stored[] | null {
  if (store === null) return null;
  try {
    const raw = store.getItem(RULE_ACTIONS_KEY);
    const parsed = list.safeParse(raw === null ? [] : JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function pendingAction(store: KeyValueStore | null, target: ActionTarget): PendingRead {
  const entries = read(store);
  if (entries === null) return { kind: "unavailable" };
  const found = entries.find((entry) => entry.key === actionKey(target));
  if (found === undefined) return { kind: "empty" };
  return { kind: "found", submitted: { action: found.action, hash: found.hash as Hex, account: getAddress(found.account) } };
}

export function storeAction(store: KeyValueStore | null, target: ActionTarget, submitted: SubmittedRuleAction | null): boolean {
  const existing = read(store);
  if (store === null || existing === null) return false;
  const others = existing.filter((entry) => entry.key !== actionKey(target));
  const updated = submitted === null ? others : [{ key: actionKey(target), ...submitted }, ...others];
  if (updated.length > MAX_PENDING_ACTIONS) return false;
  try {
    store.setItem(RULE_ACTIONS_KEY, JSON.stringify(updated));
    return true;
  } catch {
    return false;
  }
}
