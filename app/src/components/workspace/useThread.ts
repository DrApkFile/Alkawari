"use client";

import { useEffect, useRef, useState } from "react";
import type { Address } from "viem";
import type { AddressBookEntry } from "@alkawari/core";
import { browserStore } from "../../lib/addressBook.ts";
import { requestPlan } from "../../lib/planApi.ts";
import { loadThread, saveThread, type Turn } from "../../lib/thread.ts";

export interface Thread {
  readonly turns: readonly Turn[];
  readonly planning: boolean;
  readonly saveFailed: boolean;
  readonly send: (sentence: string) => void;
  readonly clear: () => void;
}

function newId(): string {
  return crypto.randomUUID();
}

export function useThread(owner: Address, book: readonly AddressBookEntry[]): Thread {
  const [turns, setTurns] = useState<readonly Turn[]>([]);
  const [saveFailed, setSaveFailed] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    setTurns(loadThread(browserStore()));
    loaded.current = true;
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    setSaveFailed(!saveThread(browserStore(), turns));
  }, [turns]);

  const planning = turns.some((turn) => turn.outcome.kind === "pending");

  async function plan(id: string, sentence: string) {
    const result = await requestPlan({ sentence, connectedAddress: owner, addressBook: [...book] }, fetch);
    const outcome = result.ok ? { kind: "answered" as const, response: result.response } : { kind: "failed" as const, message: result.message };
    setTurns((current) => current.map((turn) => (turn.id === id ? { ...turn, outcome } : turn)));
  }

  function send(sentence: string) {
    if (planning || sentence.trim().length === 0) return;
    const id = newId();
    setTurns((current) => [...current, { id, sentence, outcome: { kind: "pending" }, restored: false }]);
    void plan(id, sentence);
  }

  function clear() {
    setTurns([]);
  }

  return { turns, planning, saveFailed, send, clear };
}
