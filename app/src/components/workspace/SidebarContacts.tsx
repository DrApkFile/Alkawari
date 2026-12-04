"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { DEMO_ADDRESS_BOOK } from "../../lib/break/demo.ts";
import { AddContactModal } from "./AddContactModal.tsx";
import { ContactRow } from "./ContactRow.tsx";
import { InfoTip } from "./InfoTip.tsx";
import { SECTION_LABEL } from "./sidebarStyles.ts";
import type { Contacts } from "./useContacts.ts";

const PROBLEMS = {
  unreadable: "Your saved address book could not be read, so it is shown empty. The saved copy was not changed.",
  invalid: "Your saved address book has entries Alkawari can't use, so it is shown empty. The saved copy was not changed.",
  unavailable: "This browser does not allow local storage, so entries last only until you close the page.",
} as const;

const SWITCH = "appearance-none relative w-7 h-4 shrink-0 rounded-full bg-[rgba(30,50,90,0.2)] checked:bg-[rgba(30,50,90,0.85)] transition-colors cursor-pointer before:absolute before:top-0.5 before:left-0.5 before:w-3 before:h-3 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-3 focus-visible:outline-2 focus-visible:outline-[rgba(30,50,90,0.5)]";
const NOTE = "mx-2 my-1 text-[11px] leading-snug text-amber-900";

export function SidebarContacts({ contacts }: { readonly contacts: Contacts }) {
  const [adding, setAdding] = useState(false);
  const { book, demo } = contacts;
  const shown = demo ? DEMO_ADDRESS_BOOK : book;
  return (
    <section aria-labelledby="book-title">
      <div className="flex items-center gap-1.5 px-2 h-7">
        <h2 id="book-title" className={SECTION_LABEL}>Contacts</h2>
        <span className="text-[11px] text-[rgba(30,50,90,0.6)]" data-testid="contacts-count">{shown.length}</span>
        <span className="flex-1" />
        {!demo && (
          <button type="button" aria-label="Add contact" title="Add contact" onClick={() => { setAdding(true); }} className="p-1 rounded-lg hover:bg-white/60 cursor-pointer">
            <Plus className="w-3.5 h-3.5" aria-hidden />
          </button>
        )}
      </div>
      <div id="demo-contacts-title" className="flex items-center gap-2 px-2 h-8 text-[12px]">
        <input id="demo-switch" type="checkbox" role="switch" className={SWITCH} checked={demo} onChange={(event) => { contacts.setDemo(event.target.checked); }} />
        <label htmlFor="demo-switch" className="cursor-pointer">Use demo contacts</label>
        <span className="rounded-md bg-amber-300/50 text-amber-950 px-1.5 text-[10px] font-medium tracking-wider">DEMO</span>
        <InfoTip label="About demo contacts">DEMO address book, the same fixed entries as /break. Nobody we know holds these addresses; a rule you sign with them pays these exact addresses.</InfoTip>
      </div>
      {!demo && contacts.loadProblem !== null && <p className={NOTE} role="status">{PROBLEMS[contacts.loadProblem]}</p>}
      {!demo && contacts.saveFailed && <p className={NOTE} role="status">The last change could not be saved in this browser. It applies until you close the page.</p>}
      {shown.length === 0 ? (
        <p className="px-2 py-1 text-[12px] text-[rgba(30,50,90,0.6)]">No contacts yet</p>
      ) : (
        <ul className={demo ? "" : "ledger"} data-testid={demo ? "demo-contacts" : "contacts"}>
          {shown.map((entry) => (
            <ContactRow key={entry.label} label={entry.label} address={entry.address} onRemove={demo ? null : () => { contacts.change(book.filter((other) => other.label !== entry.label)); }} />
          ))}
        </ul>
      )}
      {adding && <AddContactModal book={book} onAdd={contacts.change} onClose={() => { setAdding(false); }} />}
    </section>
  );
}
