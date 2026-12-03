"use client";

import { Fragment } from "react";
import { DEMO_ADDRESS_BOOK } from "../lib/break/demo.ts";

interface Props {
  readonly on: boolean;
  readonly onToggle: (on: boolean) => void;
}

export function DemoContacts({ on, onToggle }: Props) {
  return (
    <section className="panel" aria-labelledby="demo-contacts-title">
      <h2 id="demo-contacts-title">Contacts</h2>
      <label className="toggle">
        <input type="checkbox" checked={on} onChange={(event) => { onToggle(event.target.checked); }} />{" "}
        <strong>Use demo contacts</strong> (DEMO)
      </label>
      {on && (
        <>
          <p className="tag">
            DEMO address book: the same fixed entries as /break. Nobody we know holds these addresses; a rule you sign with them pays these
            exact addresses.
          </p>
          <dl className="facts" data-testid="demo-contacts">
            {DEMO_ADDRESS_BOOK.map((entry) => (
              <Fragment key={entry.label}>
                <dt>{entry.label}</dt>
                <dd><code className="address">{entry.address}</code></dd>
              </Fragment>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}
