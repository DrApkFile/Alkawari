"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { TESTNET_REGISTRY } from "@alkawari/core";
import { browserStore, loadBook } from "../../lib/addressBook.ts";
import { liveReadBackIo } from "../../lib/readback.ts";
import type { ReceiptCheck } from "../../lib/receiptCheck.ts";
import { NOT_READABLE_YET, READ_RETRIES, readReceiptOnce, sleepMs, withRetries } from "../../lib/receiptRead.ts";
import type { SignedRecord } from "../../lib/signedRules.ts";
import { Panel } from "../ui/Panel.tsx";
import { PillButton } from "../ui/PillButton.tsx";
import { BAD, CODE, H2, LABEL, LEDGER, MUTED_SMALL, NOTICE, OK, STALE } from "../ui/styles.ts";

interface Props {
  readonly record: SignedRecord;
}

type View = { readonly phase: "reading"; readonly retry: number } | { readonly phase: "done"; readonly check: ReceiptCheck };

function Mismatch({ check }: { readonly check: Extract<ReceiptCheck, { kind: "mismatch" }> }) {
  return (
    <>
      <p className={`${BAD} text-lg my-2`}><strong>✗ does not match the chain</strong></p>
      {check.fieldChanges.length > 0 && (
        <ul className={LEDGER}>
          {check.fieldChanges.map((change) => (
            <li key={change.field}>
              <span className={LABEL}>{change.label}</span>
              <span>you signed: {change.before}</span>
              <span className={BAD}>on chain: {change.after}</span>
            </li>
          ))}
        </ul>
      )}
      {check.onlyLocalText && (
        <p className={NOTICE}>
          Every on-chain value equals what you signed. The text differs only in words Alkawari fills in from this browser: an address-book
          name, or which limits were defaults.
        </p>
      )}
      <ul className={LEDGER}>
        {check.lineChanges.map((change) => (
          <li key={change.line}>
            <span className={LABEL}>Line {change.line}</span>
            <span>signed: {change.signed ?? "(no line)"}</span>
            <span className={BAD}>from chain: {change.chain ?? "(no line)"}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

export function ReadBackCheck({ record }: Props) {
  const [view, setView] = useState<View>({ phase: "reading", retry: 0 });
  const live = useRef(true);

  const run = useCallback(async () => {
    setView({ phase: "reading", retry: 0 });
    const loaded = loadBook(browserStore());
    const book = loaded.ok ? loaded.book : [];
    const check = await withRetries(() => readReceiptOnce(liveReadBackIo, record, book, TESTNET_REGISTRY), {
      sleep: sleepMs,
      onRetry: (retry) => { if (live.current) setView({ phase: "reading", retry }); },
    });
    if (live.current) setView({ phase: "done", check });
  }, [record]);

  useEffect(() => {
    live.current = true;
    void run();
    return () => { live.current = false; };
  }, [run]);

  return (
    <Panel labelledBy="readback-title" testId="readback">
      <h2 id="readback-title" className={H2}>Read back from the chain</h2>
      <p className={`${MUTED_SMALL} mb-3`}>
        Alkawari reads rule {record.ruleId} from the executor on chain {record.chainId} (<code className={CODE}>getRule</code> and its <code className={CODE}>RuleCreated</code>{" "}
        event), renders it with the same code that wrote your summary, and compares the two byte for byte.
      </p>
      {view.phase === "reading" && <p>{view.retry === 0 ? "Reading the rule back…" : `Not readable yet; trying again (${view.retry} of ${READ_RETRIES})…`}</p>}
      {view.phase === "done" && view.check.kind === "match" && <p className={`${OK} text-lg my-2`}><strong>✓ matches the chain</strong></p>}
      {view.phase === "done" && view.check.kind === "mismatch" && <Mismatch check={view.check} />}
      {view.phase === "done" && view.check.kind === "not_yet" && (
        <p className={STALE} role="status"><strong>{NOT_READABLE_YET}</strong> {view.check.message} Nothing changed.</p>
      )}
      {view.phase === "done" && view.check.kind === "unreadable" && <p className={NOTICE}><strong>Could not compare:</strong> {view.check.message}</p>}
      <PillButton variant="secondary" disabled={view.phase === "reading"} onClick={() => { void run(); }}>Read again</PillButton>
    </Panel>
  );
}
