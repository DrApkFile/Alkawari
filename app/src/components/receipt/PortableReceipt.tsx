"use client";

import { useRef, useState } from "react";
import { TESTNET_REGISTRY } from "@alkawari/core";
import { exportReceipt, importReceipt, MAX_RECEIPT_BYTES, verifyImportedReceipt, type ReceiptTarget } from "../../lib/portableReceipt.ts";
import { liveReadBackIo } from "../../lib/readback.ts";
import type { ReceiptCheck } from "../../lib/receiptCheck.ts";
import type { SignedRecord } from "../../lib/signedRules.ts";
import { Panel } from "../ui/Panel.tsx";
import { PillButton } from "../ui/PillButton.tsx";
import { BAD, ERROR, H2, MUTED_SMALL, NOTICE, OK, SUMMARY } from "../ui/styles.ts";

interface Copy { readonly record: SignedRecord; readonly check: ReceiptCheck }

export function PortableReceipt({ target, record }: { readonly target: ReceiptTarget; readonly record: SignedRecord | null }) {
  const [copy, setCopy] = useState<Copy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  function download() {
    if (record === null) return;
    const url = URL.createObjectURL(new Blob([exportReceipt(record)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `alkawari-receipt-${target.deployment}-${target.chainId}-${target.ruleId.toString()}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function checkFile(file: File) {
    setCopy(null);
    setError(null);
    if (file.size > MAX_RECEIPT_BYTES) { setError("This receipt file is too large."); return; }
    setBusy(true);
    try {
      const parsed = importReceipt(await file.text(), target);
      if (!parsed.ok) { setError(parsed.message); return; }
      const checked = await verifyImportedReceipt(liveReadBackIo, target, parsed.record, TESTNET_REGISTRY);
      setCopy({ record: parsed.record, check: checked });
    } catch {
      setError("The file or network could not be read. Nothing was added to this browser's signing history.");
    } finally {
      setBusy(false);
    }
  }

  const check = copy?.check;
  return (
    <Panel labelledBy="portable-title">
      <h2 id="portable-title" className={H2}>Take this receipt with you</h2>
      <p className={`${MUTED_SMALL} mb-3`}>Download the summary and creation details, then open the copy on this rule&rsquo;s receipt page in another browser. Importing only checks public chain data; it never asks for a wallet signature.</p>
      <div className="flex flex-wrap gap-2">
        {record !== null && <PillButton variant="secondary" onClick={download}>Download receipt</PillButton>}
        <PillButton variant="secondary" disabled={busy} onClick={() => { input.current?.click(); }}>{busy ? "Checking receipt…" : "Check a receipt file"}</PillButton>
        <input ref={input} type="file" accept="application/json,.json" aria-label="Receipt file" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file !== undefined) void checkFile(file); event.target.value = ""; }} />
      </div>
      {error !== null && <p className={`${ERROR} mt-3`} role="alert">{error}</p>}
      {copy !== null && (
        <div className="mt-3">
          <p className={NOTICE}>Imported copy. Its fingerprint checks file consistency, not who wrote or approved it. The on-chain comparison checks the rule parameters; the file is not added to trusted signing history.</p>
          <p className={SUMMARY}>{copy.record.summary}</p>
          {check?.kind === "match" && <p className={OK}>The receipt parameters and rendered summary match the chain.</p>}
          {check?.kind === "mismatch" && <><p className={check.onlyLocalText ? NOTICE : BAD}>{check.onlyLocalText ? "The on-chain parameters match. Contact names or default-limit wording differ in this browser." : "The receipt parameters do not match the chain."}</p>{check.fieldChanges.map((change) => <p key={change.field} className={BAD}>{change.label}: file {change.before}; chain {change.after}</p>)}</>}
          {(check?.kind === "not_yet" || check?.kind === "unreadable") && <p className={NOTICE}>{check.message}</p>}
        </div>
      )}
    </Panel>
  );
}
