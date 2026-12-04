import { Fragment } from "react";
import { Panel } from "../ui/Panel.tsx";
import { CODE, FACTS, H2, MUTED_SMALL, TAG } from "../ui/styles.ts";
import { DEMO_ADDRESS_BOOK, DEMO_NOTE, DEMO_OWNER } from "../../lib/break/demo.ts";

export function DemoBook() {
  return (
    <Panel labelledBy="demo-book-title">
      <h2 id="demo-book-title" className={H2}>DEMO wallet and address book</h2>
      <p className={TAG}>{DEMO_NOTE}</p>
      <dl className={FACTS}>
        <dt>Connected wallet (self)</dt>
        <dd><code className={CODE}>{DEMO_OWNER}</code></dd>
        {DEMO_ADDRESS_BOOK.map((entry) => (
          <Fragment key={entry.label}>
            <dt>book:{entry.label}</dt>
            <dd><code className={CODE}>{entry.address}</code></dd>
          </Fragment>
        ))}
      </dl>
      <p className={`${MUTED_SMALL} mt-3`}>Network: testnet (Base Sepolia, Unichain Sepolia). Any other recipient must be a full 0x address typed in your sentence.</p>
    </Panel>
  );
}
