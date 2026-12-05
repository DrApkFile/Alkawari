import { z } from "zod";
import { browserStore } from "./addressBook.ts";

export const MY_RULES_KEY = "alkawari.myRules.v1";
export const RULES_CHANGED = "alkawari:rules-changed";
const MAX_REMEMBERED = 50;

const uint = z.string().regex(/^(0|[1-9]\d*)$/);
const pointerSchema = z.strictObject({ deployment: z.number().int().positive().optional(), chainId: z.number().int(), ruleId: uint, fromBlock: uint });
const listSchema = z.array(pointerSchema).max(MAX_REMEMBERED);

export type RulePointer = z.infer<typeof pointerSchema>;

export function readRules(): RulePointer[] {
  const store = browserStore();
  if (store === null) return [];
  try {
    const text = store.getItem(MY_RULES_KEY);
    if (text === null) return [];
    const parsed = listSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

export function rememberRule(pointer: RulePointer): void {
  const store = browserStore();
  if (store === null) return;
  const others = readRules().filter((rule) => rule.deployment !== pointer.deployment || rule.chainId !== pointer.chainId || rule.ruleId !== pointer.ruleId);
  try {
    store.setItem(MY_RULES_KEY, JSON.stringify([pointer, ...others].slice(0, MAX_REMEMBERED)));
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") window.dispatchEvent(new Event(RULES_CHANGED));
  } catch {
    return;
  }
}
