"use client";

import { useCallback, useEffect, useState } from "react";
import type { Address } from "viem";
import { TESTNET_REGISTRY } from "@alkawari/core";
import { browserStore, loadBook } from "../../lib/addressBook.ts";
import { liveReadBackIo, readRuleBack } from "../../lib/readback.ts";
import { checkReceipt, type ReceiptCheck } from "../../lib/receiptCheck.ts";
import type { SignedRecord } from "../../lib/signedRules.ts";

interface Props {
  readonly executor: Address;
  readonly record: SignedRecord;
}

type View = { readonly phase: "reading" } | { readonly phase: "failed"; readonly message: string } | { readonly phase: "done"; readonly check: ReceiptCheck };

function Mismatch({ check }: { readonly check: Extract<ReceiptCheck, { kind: "mismatch" }> }) {
  return (
    <>
      <p className="bad"><strong>✗ does not match the chain</strong></p>
      {check.fieldChanges.length > 0 && (
        <ul className="ledger">
          {check.fieldChanges.map((change) => (
            <li key={change.field}>
              <span className="label">{change.label}</span>
              <span>you signed: {change.before}</span>
              <span className="bad">on chain: {change.after}</span>
            </li>
          ))}
        </ul>
      )}
      {check.onlyLocalText && (
        <p className="notice">
          Every on-chain value equals what you signed. The text differs only in words Alkawari fills in from this browser: an address-book
          name, or which limits were defaults.
        </p>
      )}
      <ul className="ledger">
        {check.lineChanges.map((change) => (
          <li key={change.line}>
            <span className="label">Line {change.line}</span>
            <span>signed: {change.signed ?? "(no line)"}</span>
            <span className="bad">from chain: {change.chain ?? "(no line)"}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

export function ReadBackCheck({ executor, record }: Props) {
  const [view, setView] = useState<View>({ phase: "reading" });

  const run = useCallback(async () => {
    setView({ phase: "reading" });
    const read = await readRuleBack(liveReadBackIo, record.chainId, executor, BigInt(record.ruleId), record.createTxHash);
    if (!read.ok) {
      setView({ phase: "failed", message: read.message });
      return;
    }
    const loaded = loadBook(browserStore());
    setView({ phase: "done", check: checkReceipt(record, read.value, loaded.ok ? loaded.book : [], TESTNET_REGISTRY) });
  }, [executor, record]);

  useEffect(() => {
    void run();
  }, [run]);

  return (
    <section className="panel" aria-labelledby="readback-title">
      <h2 id="readback-title">Read back from the chain</h2>
      <p className="muted small">
        Alkawari reads rule {record.ruleId} from the executor (<code>getRule</code> and its <code>RuleCreated</code> event), renders it with
        the same code that wrote your summary, and compares the two byte for byte.
      </p>
      {view.phase === "reading" && <p>Reading the rule back…</p>}
      {view.phase === "failed" && <p className="error" role="alert">{view.message}</p>}
      {view.phase === "done" && view.check.kind === "match" && <p className="ok"><strong>✓ matches the chain</strong></p>}
      {view.phase === "done" && view.check.kind === "mismatch" && <Mismatch check={view.check} />}
      {view.phase === "done" && view.check.kind === "unreadable" && <p className="bad"><strong>✗ could not compare:</strong> {view.check.message}</p>}
      <button type="button" className="secondary" disabled={view.phase === "reading"} onClick={() => { void run(); }}>Read again</button>
    </section>
  );
}
