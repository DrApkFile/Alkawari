"use client";

import { useState } from "react";
import { encodeFunctionData, type Address } from "viem";
import { CANCEL_RULE_ABI } from "../../lib/abi.ts";
import { preflightClient } from "../../lib/clients.ts";
import { runPreflight, type StepResult } from "../../lib/preflight.ts";
import { readReceipt, RECEIPT_TIMEOUT_MS, type TxState } from "../../lib/receipts.ts";
import { sendTx, switchToChain } from "../../lib/wallet.ts";
import { TxLink } from "../TxLink.tsx";
import { Panel } from "../ui/Panel.tsx";
import { PillButton } from "../ui/PillButton.tsx";
import { BAD, CODE, ERROR, H2, MUTED, NOTICE, OK, STALE } from "../ui/styles.ts";
import { useWallet } from "../useWallet.ts";

interface Props {
  readonly chainId: number;
  readonly executor: Address;
  readonly ruleId: bigint;
  readonly cancelled: boolean;
}

const RECHECK_TIMEOUT_MS = 5_000;

export function CancelRule({ chainId, executor, ruleId, cancelled }: Props) {
  const wallet = useWallet();
  const [check, setCheck] = useState<StepResult | null>(null);
  const [tx, setTx] = useState<TxState | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const data = encodeFunctionData({ abi: CANCEL_RULE_ABI, functionName: "cancelRule", args: [ruleId] });

  async function cancel() {
    const { provider, account } = wallet;
    if (provider === null || account === null) return;
    setBusy(true);
    setMessage(null);
    const report = await runPreflight(preflightClient(chainId), account, null, { to: executor, data });
    setCheck(report.createRule);
    if (report.createRule.kind !== "passes") {
      setBusy(false);
      return;
    }
    const switched = await switchToChain(provider, chainId);
    const sent = switched.ok ? await sendTx(provider, account, { chainId, to: executor, data }) : switched;
    if (!sent.ok) {
      setMessage(sent.message);
      setBusy(false);
      return;
    }
    setTx({ state: "UNKNOWN", hash: sent.value });
    setTx(await readReceipt(chainId, sent.value, RECEIPT_TIMEOUT_MS));
    setBusy(false);
  }

  async function recheck(hash: TxState["hash"]) {
    setTx(await readReceipt(chainId, hash, RECHECK_TIMEOUT_MS));
  }

  if (cancelled) return <p className={`${MUTED} my-4 px-2`}>This rule is cancelled. It can&rsquo;t run again.</p>;

  return (
    <Panel labelledBy="cancel-title">
      <h2 id="cancel-title" className={H2}>Cancel</h2>
      <p className={`${MUTED} mb-3`}>Cancelling stops the rule for good. Alkawari simulates the call first; your wallet then asks you to sign.</p>
      {wallet.account === null ? (
        <PillButton variant="secondary" disabled={wallet.connecting} onClick={wallet.connect}>Connect wallet to cancel</PillButton>
      ) : (
        <PillButton variant="danger" disabled={busy || tx !== null} onClick={() => { void cancel(); }}>Cancel this rule</PillButton>
      )}
      {check?.kind === "reverts" && <p className={`${BAD} mt-2`}>Cancel would revert: <code className={CODE}>{check.name}</code>. {check.message}</p>}
      {check?.kind === "unchecked" && <p className={`${STALE} mt-2`}>{check.message}</p>}
      {tx?.state === "Confirmed" && <p className={`${OK} mt-2`}>Cancelled in block {tx.blockNumber.toString()}: <TxLink chainId={chainId} hash={tx.hash} />. The status above updates from the chain.</p>}
      {tx?.state === "Failed" && <p className={`${BAD} mt-2`}>The cancel transaction reverted: <TxLink chainId={chainId} hash={tx.hash} />. Nothing changed.</p>}
      {tx?.state === "UNKNOWN" && (
        <div className={`${NOTICE} space-y-2`}>
          <p><strong>UNKNOWN</strong>: <TxLink chainId={chainId} hash={tx.hash} /> was sent; no receipt yet. Do not send it again.</p>
          <PillButton variant="secondary" onClick={() => { void recheck(tx.hash); }}>Read this transaction again</PillButton>
        </div>
      )}
      {message !== null && <p className={`${ERROR} mt-2`} role="alert">{message}</p>}
    </Panel>
  );
}
