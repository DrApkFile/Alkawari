import { Fragment } from "react";
import { DEMO_ADDRESS_BOOK, DEMO_NOTE, DEMO_OWNER } from "../../lib/break/demo.ts";

export function DemoBook() {
  return (
    <section className="panel" aria-labelledby="demo-book-title">
      <h2 id="demo-book-title">DEMO wallet and address book</h2>
      <p className="tag">{DEMO_NOTE}</p>
      <dl className="facts">
        <dt>Connected wallet (self)</dt>
        <dd><code>{DEMO_OWNER}</code></dd>
        {DEMO_ADDRESS_BOOK.map((entry) => (
          <Fragment key={entry.label}>
            <dt>book:{entry.label}</dt>
            <dd><code>{entry.address}</code></dd>
          </Fragment>
        ))}
      </dl>
      <p className="muted small">Network: testnet (Base Sepolia, Unichain Sepolia). Any other recipient must be a full 0x address typed in your sentence.</p>
    </section>
  );
}
