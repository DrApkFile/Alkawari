import { z } from "zod";
import type { KeyValueStore } from "./addressBook.ts";
import { planResponseSchema } from "./planApi.ts";

export const THREAD_KEY = "alkawari.thread.v1";
export const MAX_TURNS = 20;

const outcomeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("answered"), response: planResponseSchema }),
  z.strictObject({ kind: z.literal("failed"), message: z.string() }),
]);

const savedTurnSchema = z.strictObject({ id: z.string().min(1), sentence: z.string(), outcome: outcomeSchema });
const threadSchema = z.array(savedTurnSchema).max(MAX_TURNS);

export type Outcome = z.infer<typeof outcomeSchema> | { readonly kind: "pending" };

export interface Turn {
  readonly id: string;
  readonly sentence: string;
  readonly outcome: Outcome;
  readonly restored: boolean;
}

export function loadThread(store: KeyValueStore | null): Turn[] {
  if (store === null) return [];
  try {
    const text = store.getItem(THREAD_KEY);
    if (text === null) return [];
    const parsed = threadSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data.map((turn) => ({ ...turn, restored: true })) : [];
  } catch {
    return [];
  }
}

export function saveThread(store: KeyValueStore | null, turns: readonly Turn[]): boolean {
  if (store === null) return false;
  const saved = turns.flatMap((turn) => (turn.outcome.kind === "pending" ? [] : [{ id: turn.id, sentence: turn.sentence, outcome: turn.outcome }]));
  try {
    store.setItem(THREAD_KEY, JSON.stringify(saved.slice(-MAX_TURNS)));
    return true;
  } catch {
    return false;
  }
}
