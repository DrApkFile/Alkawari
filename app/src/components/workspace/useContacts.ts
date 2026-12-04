"use client";

import { useEffect, useState } from "react";
import type { AddressBookEntry } from "@alkawari/core";
import { browserStore, loadBook, saveBook, type LoadResult } from "../../lib/addressBook.ts";
import { DEMO_ADDRESS_BOOK } from "../../lib/break/demo.ts";

export type LoadProblem = Extract<LoadResult, { ok: false }>["problem"];

export interface Contacts {
  readonly book: readonly AddressBookEntry[];
  readonly active: readonly AddressBookEntry[];
  readonly demo: boolean;
  readonly loadProblem: LoadProblem | null;
  readonly saveFailed: boolean;
  readonly setDemo: (on: boolean) => void;
  readonly change: (next: readonly AddressBookEntry[]) => void;
}

export function useContacts(): Contacts {
  const [book, setBook] = useState<readonly AddressBookEntry[]>([]);
  const [loadProblem, setLoadProblem] = useState<LoadProblem | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    const loaded = loadBook(browserStore());
    if (loaded.ok) setBook(loaded.book);
    else setLoadProblem(loaded.problem);
    setDemo(!loaded.ok || loaded.book.length === 0);
  }, []);

  function change(next: readonly AddressBookEntry[]) {
    setBook(next);
    setSaveFailed(!saveBook(browserStore(), next));
  }

  return { book, active: demo ? DEMO_ADDRESS_BOOK : book, demo, loadProblem, saveFailed, setDemo, change };
}
