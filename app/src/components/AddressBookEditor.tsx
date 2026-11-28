"use client";

import { useState } from "react";
import type { AddressBookEntry } from "@alkawari/core";
import { checkEntry, type LoadResult } from "../lib/addressBook.ts";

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
    <section className="panel" aria-labelledby="book-title">
      <h2 id="book-title">Address book</h2>
      <p className="muted">Names you can use in a sentence, such as &ldquo;send 10% to savings&rdquo;. Kept only in this browser.</p>
      {loadProblem !== null && <p className="notice" role="status">{PROBLEMS[loadProblem]}</p>}
      {saveFailed && <p className="notice" role="status">The last change could not be saved in this browser. It applies until you close the page.</p>}
      {book.length === 0 ? (
        <p className="muted">No entries yet.</p>
      ) : (
        <ul className="ledger">
          {book.map((entry) => (
            <li key={entry.label}>
              <span className="label">{entry.label}</span>
              <code className="address">{entry.address}</code>
              <button type="button" className="link" onClick={() => { onChange(book.filter((other) => other.label !== entry.label)); }}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="row">
        <label>
          Name
          <input value={label} onChange={(event) => { setLabel(event.target.value); }} placeholder="savings" />
        </label>
        <label className="grow">
          Address
          <input value={address} onChange={(event) => { setAddress(event.target.value); }} placeholder="0x…" spellCheck={false} />
        </label>
        <button type="button" onClick={add}>Add</button>
      </div>
      {message !== null && <p className="error" role="alert">{message}</p>}
    </section>
  );
}
