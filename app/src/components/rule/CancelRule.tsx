"use client";

import { useState } from "react";
import { encodeFunctionData, type Address } from "viem";
import { CANCEL_RULE_ABI } from "../../lib/abi.ts";
import { preflightClient } from "../../lib/clients.ts";
import { runPreflight, type StepResult } from "../../lib/preflight.ts";
import { readReceipt, RECEIPT_TIMEOUT_MS, type TxState } from "../../lib/receipts.ts";
import { sendTx, switchToChain } from "../../lib/wallet.ts";
import { TxLink } from "../TxLink.tsx";
import { useWallet } from "../useWallet.ts";
import { WalletChooser } from "../WalletChooser.tsx";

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

  if (cancelled) return <p className="muted">This rule is cancelled. It can&rsquo;t run again.</p>;

  return (
    <section className="panel" aria-labelledby="cancel-title">
      <h2 id="cancel-title">Cancel</h2>
      <p className="muted">Cancelling stops the rule for good. Alkawari simulates the call first; your wallet then asks you to sign.</p>
      {wallet.account === null ? (
        <button type="button" className="secondary" disabled={wallet.choices.length === 0} onClick={wallet.connect}>Connect wallet to cancel</button>
      ) : (
        <button type="button" className="danger" disabled={busy || tx !== null} onClick={() => { void cancel(); }}>Cancel this rule</button>
      )}
      {check?.kind === "reverts" && <p className="bad">Cancel would revert: <code>{check.name}</code>. {check.message}</p>}
      {check?.kind === "unchecked" && <p className="stale">{check.message}</p>}
      {tx?.state === "Confirmed" && <p className="ok">Cancelled in block {tx.blockNumber.toString()}: <TxLink chainId={chainId} hash={tx.hash} />. The status above updates from the chain.</p>}
      {tx?.state === "Failed" && <p className="bad">The cancel transaction reverted: <TxLink chainId={chainId} hash={tx.hash} />. Nothing changed.</p>}
      {tx?.state === "UNKNOWN" && (
        <div className="notice">
          <p><strong>UNKNOWN</strong>: <TxLink chainId={chainId} hash={tx.hash} /> was sent; no receipt yet. Do not send it again.</p>
          <button type="button" className="secondary" onClick={() => { void recheck(tx.hash); }}>Read this transaction again</button>
        </div>
      )}
      {message !== null && <p className="error" role="alert">{message}</p>}
      <WalletChooser wallet={wallet} />
      {wallet.message !== null && <p className="error" role="alert">{wallet.message}</p>}
    </section>
  );
}
