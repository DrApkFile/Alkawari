import { describe, expect, it } from "vitest";
import { loadThread, saveThread, THREAD_KEY, type Turn } from "../src/lib/thread.ts";
import type { KeyValueStore } from "../src/lib/addressBook.ts";

function memory(initial: Record<string, string> = {}): KeyValueStore & { readonly data: Record<string, string> } {
  const data = { ...initial };
  return { data, getItem: (key) => data[key] ?? null, setItem: (key, value) => { data[key] = value; } };
}

const failed: Turn = { id: "a", sentence: "pay mum", outcome: { kind: "failed", message: "Network error; nothing changed." }, restored: false };
const pending: Turn = { id: "b", sentence: "pay savings", outcome: { kind: "pending" }, restored: false };

describe("thread kept in this browser", () => {
  it("saves finished turns, drops pending ones, and marks loaded turns as restored", () => {
    const store = memory();
    expect(saveThread(store, [failed, pending])).toBe(true);
    expect(loadThread(store)).toEqual([{ ...failed, restored: true }]);
  });

  it("reads a corrupt or foreign value as an empty thread", () => {
    expect(loadThread(memory({ [THREAD_KEY]: "{not json" }))).toEqual([]);
    expect(loadThread(memory({ [THREAD_KEY]: JSON.stringify([{ id: "x", sentence: "s", outcome: { kind: "answered", response: { status: "verified" } } }]) }))).toEqual([]);
  });

  it("reports a store that throws instead of pretending it saved", () => {
    const throwing: KeyValueStore = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("full"); } };
    expect(loadThread(throwing)).toEqual([]);
    expect(saveThread(throwing, [failed])).toBe(false);
    expect(saveThread(null, [failed])).toBe(false);
  });
});
