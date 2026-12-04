"use client";

import { Fragment } from "react";
import { DEMO_ADDRESS_BOOK } from "../lib/break/demo.ts";
import { Panel } from "./ui/Panel.tsx";
import { ADDRESS, FACTS, H2, TAG } from "./ui/styles.ts";

interface Props {
  readonly on: boolean;
  readonly onToggle: (on: boolean) => void;
}

export function DemoContacts({ on, onToggle }: Props) {
  return (
    <Panel labelledBy="demo-contacts-title">
      <h2 id="demo-contacts-title" className={H2}>Contacts</h2>
      <label className="flex items-center gap-2 cursor-pointer">
        <input type="checkbox" className="w-4 h-4 accent-[rgb(30,50,90)]" checked={on} onChange={(event) => { onToggle(event.target.checked); }} />{" "}
        <strong>Use demo contacts</strong> (DEMO)
      </label>
      {on && (
        <>
          <p className={`${TAG} mt-3`}>
            DEMO address book: the same fixed entries as /break. Nobody we know holds these addresses; a rule you sign with them pays these
            exact addresses.
          </p>
          <dl className={FACTS} data-testid="demo-contacts">
            {DEMO_ADDRESS_BOOK.map((entry) => (
              <Fragment key={entry.label}>
                <dt>{entry.label}</dt>
                <dd><code className={ADDRESS}>{entry.address}</code></dd>
              </Fragment>
            ))}
          </dl>
        </>
      )}
    </Panel>
  );
}
