"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { getAddress } from "viem";
import { DEMO_ADDRESS_BOOK } from "../../lib/break/demo.ts";
import { shortAddress } from "../../lib/walletChain.ts";
import { MUTED_SMALL, NOTICE, TAG, TEXT_BUTTON } from "../ui/styles.ts";
import { AddContactModal } from "./AddContactModal.tsx";
import { SECTION_TITLE, SIDEBAR_ITEM } from "./sidebarStyles.ts";
import type { Contacts } from "./useContacts.ts";

const PROBLEMS = {
  unreadable: "Your saved address book could not be read, so it is shown empty. The saved copy was not changed.",
  invalid: "Your saved address book has entries Alkawari can't use, so it is shown empty. The saved copy was not changed.",
  unavailable: "This browser does not allow local storage, so entries last only until you close the page.",
} as const;

const ROW = "flex items-baseline justify-between gap-2 px-2 py-1 text-[13px] min-w-0";

export function SidebarContacts({ contacts }: { readonly contacts: Contacts }) {
  const [adding, setAdding] = useState(false);
  const { book, demo } = contacts;
  return (
    <section aria-labelledby="book-title">
      <h2 id="book-title" className={SECTION_TITLE}>Contacts</h2>
      <label id="demo-contacts-title" className="flex items-center gap-2 px-2 py-1 text-[13px] cursor-pointer">
        <input type="checkbox" className="w-4 h-4 accent-[rgb(30,50,90)]" checked={demo} onChange={(event) => { contacts.setDemo(event.target.checked); }} />
        <span>Use demo contacts</span>
        <span className="rounded-full bg-amber-300/40 border border-amber-500/40 text-amber-950 px-1.5 text-[10px] tracking-wider">DEMO</span>
      </label>
      {demo ? (
        <>
          <p className={`${TAG} mx-2 mt-1 text-[11px]!`}>DEMO address book, the same as /break. A rule signed with these pays these exact addresses.</p>
          <ul data-testid="demo-contacts">
            {DEMO_ADDRESS_BOOK.map((entry) => (
              <li key={entry.label} className="px-2 py-1 text-[13px]">
                <span className="font-medium">{entry.label}</span>
                <code className="address block font-mono text-[11px] text-[#5E6470] break-all">{entry.address}</code>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          {contacts.loadProblem !== null && <p className={`${NOTICE} text-[12px]`} role="status">{PROBLEMS[contacts.loadProblem]}</p>}
          {contacts.saveFailed && <p className={`${NOTICE} text-[12px]`} role="status">The last change could not be saved in this browser. It applies until you close the page.</p>}
          {book.length === 0 ? <p className={`${MUTED_SMALL} px-2`}>No contacts yet.</p> : (
            <ul className="ledger" data-testid="contacts">
              {book.map((entry) => (
                <li key={entry.label} className={ROW}>
                  <span className="font-medium min-w-0 truncate">{entry.label}</span>
                  <span className="flex items-baseline gap-2 min-w-0">
                    <code className="address font-mono text-[11px] text-[#5E6470]" title={entry.address}>{shortAddress(getAddress(entry.address))}<span className="sr-only">{entry.address}</span></code>
                    <button type="button" className={`${TEXT_BUTTON} text-[11px]`} onClick={() => { contacts.change(book.filter((other) => other.label !== entry.label)); }}>Remove<span className="sr-only"> {entry.label}</span></button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className={SIDEBAR_ITEM} onClick={() => { setAdding(true); }}><Plus className="w-4 h-4" aria-hidden /> Add contact</button>
        </>
      )}
      {adding && <AddContactModal book={book} onAdd={contacts.change} onClose={() => { setAdding(false); }} />}
    </section>
  );
}
