"use client";

import { useState } from "react";
import type { AddressBookEntry } from "@alkawari/core";
import { checkEntry, type LoadResult } from "../lib/addressBook.ts";
import { Panel } from "./ui/Panel.tsx";
import { PillButton } from "./ui/PillButton.tsx";
import { ADDRESS, ERROR, FIELD, H2, INPUT, LABEL, LEDGER, MUTED, NOTICE, ROW, TEXT_BUTTON } from "./ui/styles.ts";

interface Props {
  readonly book: readonly AddressBookEntry[];
  readonly loadProblem: Extract<LoadResult, { ok: false }>["problem"] | null;
  readonly saveFailed: boolean;
  readonly onChange: (book: readonly AddressBookEntry[]) => void;
}

const PROBLEMS = {
  unreadable: "Your saved address book could not be read, so it is shown empty. The saved copy was not changed.",
  invalid: "Your saved address book has entries Alkawari can't use, so it is shown empty. The saved copy was not changed.",
  unavailable: "This browser does not allow local storage, so entries last only until you close the page.",
} as const;

export function AddressBookEditor({ book, loadProblem, saveFailed, onChange }: Props) {
  const [label, setLabel] = useState("");
  const [address, setAddress] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  function add() {
    const checked = checkEntry(label, address, book);
    if (!checked.ok) {
      setMessage(checked.message);
      return;
    }
    onChange([...book, checked.entry]);
    setLabel("");
    setAddress("");
    setMessage(null);
  }

  return (
    <Panel labelledBy="book-title">
      <h2 id="book-title" className={H2}>Address book</h2>
      <p className={`${MUTED} mb-2`}>Names you can use in a sentence, such as &ldquo;send 10% to savings&rdquo;. Kept only in this browser.</p>
      {loadProblem !== null && <p className={NOTICE} role="status">{PROBLEMS[loadProblem]}</p>}
      {saveFailed && <p className={NOTICE} role="status">The last change could not be saved in this browser. It applies until you close the page.</p>}
      {book.length === 0 ? (
        <p className={`${MUTED} my-2`}>No entries yet.</p>
      ) : (
        <ul className={LEDGER}>
          {book.map((entry) => (
            <li key={entry.label}>
              <span className={LABEL}>{entry.label}</span>
              <code className={ADDRESS}>{entry.address}</code>
              <button type="button" className={TEXT_BUTTON} onClick={() => { onChange(book.filter((other) => other.label !== entry.label)); }}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className={ROW}>
        <label className={FIELD}>
          Name
          <input className={INPUT} value={label} onChange={(event) => { setLabel(event.target.value); }} placeholder="savings" />
        </label>
        <label className={`${FIELD} flex-[1_1_220px]`}>
          Address
          <input className={INPUT} value={address} onChange={(event) => { setAddress(event.target.value); }} placeholder="0x…" spellCheck={false} />
        </label>
        <PillButton onClick={add}>Add</PillButton>
      </div>
      {message !== null && <p className={`${ERROR} mt-2`} role="alert">{message}</p>}
    </Panel>
  );
}
