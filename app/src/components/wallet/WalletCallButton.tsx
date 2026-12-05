"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isAddressEqual, type Address, type TransactionReceipt } from "viem";
import { browserStore } from "../../lib/addressBook.ts";
import { preflightClient, publicClient } from "../../lib/clients.ts";
import { runPreflight, type StepResult } from "../../lib/preflight.ts";
import { readReceipt, RECEIPT_TIMEOUT_MS, type TxState } from "../../lib/receipts.ts";
import { pendingWalletCall, readWalletCalls, saveWalletCall, type PendingWalletCall } from "../../lib/walletCallStore.ts";
import { sendTx, switchToChain, type TxRequest } from "../../lib/wallet.ts";
import { useWallet } from "../useWallet.ts";
import { TxLink } from "../TxLink.tsx";
import { PillButton } from "../ui/PillButton.tsx";
import { BAD, NOTICE, OK } from "../ui/styles.ts";

interface Props {
  readonly scope: string;
  readonly account: Address;
  readonly label: string;
  readonly request: TxRequest | null;
  readonly confirm: (receipt: TransactionReceipt, call: PendingWalletCall) => boolean;
  readonly onConfirmed: (receipt: TransactionReceipt) => void;
}

const RECHECK_TIMEOUT_MS = 5_000;

export function WalletCallButton({ scope, account, label, request, confirm, onConfirmed }: Props) {
  const wallet = useWallet();
  const [pending, setPending] = useState<PendingWalletCall | null>(null);
  const [tx, setTx] = useState<TxState | null>(null);
  const [check, setCheck] = useState<StepResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [historyReady, setHistoryReady] = useState(false);
  const [verified, setVerified] = useState(false);
  const [txChainId, setTxChainId] = useState<number | null>(null);
  const [txLabel, setTxLabel] = useState<string | null>(null);
  const active = useRef(false);
  const generation = useRef(0);
  const completed = useRef(onConfirmed);
  completed.current = onConfirmed;

  const read = useCallback(async (call: PendingWalletCall, timeout: number) => {
    const version = generation.current;
    const result = await readReceipt(call.chainId, call.hash, timeout);
    if (version !== generation.current) return;
    setTx(result.state === "Confirmed" ? { ...result, hash: result.receipt.transactionHash } : result);
    setTxChainId(call.chainId);
    setTxLabel(call.label);
    let matches = false;
    if (result.state === "Confirmed") {
      const sent = await publicClient(call.chainId).getTransaction({ hash: result.receipt.transactionHash });
      matches = sent.to !== null && isAddressEqual(sent.to, call.to) && isAddressEqual(sent.from, call.account) && sent.input === call.data && sent.value === BigInt(call.value) && confirm(result.receipt, call);
      if (version !== generation.current) return;
    }
    if (result.state === "Failed" || matches) {
      if (!saveWalletCall(browserStore(), call.scope, null)) setMessage("The transaction was checked, but its local pending record could not be cleared.");
      setPending(null);
      setVerified(matches);
      if (matches && result.state === "Confirmed") completed.current(result.receipt);
    }
  }, [confirm]);

  useEffect(() => {
    generation.current += 1;
    const version = generation.current;
    const history = readWalletCalls(browserStore());
    setHistoryReady(history.ok);
    const saved = history.ok ? history.calls.find((call) => call.scope === scope) ?? null : null;
    setPending(saved);
    setTxChainId(saved?.chainId ?? null);
    setTxLabel(saved?.label ?? null);
    setTx(saved === null ? null : { state: "UNKNOWN", hash: saved.hash });
    setVerified(false);
    if (saved !== null) void read(saved, RECHECK_TIMEOUT_MS).catch(() => { if (version === generation.current) setMessage("Could not verify the earlier transaction. Read it again before sending anything new."); });
    return () => { generation.current += 1; };
  }, [scope, read, wallet.account]);

  async function run(recheck: boolean) {
    if (active.current) return;
    const version = generation.current;
    active.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const history = readWalletCalls(browserStore());
      setHistoryReady(history.ok);
      if (!history.ok) return;
      const saved = history.calls.find((call) => call.scope === scope) ?? pending;
      if (saved !== null) { setPending(saved); await read(saved, RECHECK_TIMEOUT_MS); return; }
      if (recheck || request === null || wallet.provider === null || wallet.account === null || !isAddressEqual(wallet.account, account)) return;
      const report = await runPreflight(preflightClient(request.chainId), account, null, request);
      if (version !== generation.current) return;
      setCheck(report.createRule);
      if (report.createRule.kind !== "passes") return;
      const switched = await switchToChain(wallet.provider, request.chainId);
      if (version !== generation.current) return;
      const sent = switched.ok ? await sendTx(wallet.provider, account, request) : switched;
      if (!sent.ok) { if (version === generation.current) setMessage(sent.message); return; }
      const entry = pendingWalletCall(scope, label, account, sent.value, request);
      const persisted = saveWalletCall(browserStore(), scope, entry);
      if (version !== generation.current) return;
      if (!persisted) setMessage("The transaction was sent but could not be saved here. Keep its link before leaving this page.");
      setPending(entry);
      setTxChainId(entry.chainId);
      setTxLabel(entry.label);
      setTx({ state: "UNKNOWN", hash: entry.hash });
      await read(entry, RECEIPT_TIMEOUT_MS);
    } catch {
      if (version === generation.current) setMessage("Could not finish checking this action. If a transaction link is shown, read it before doing anything else.");
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  const owner = wallet.account !== null && isAddressEqual(wallet.account, account);
  const chainId = txChainId;
  return (
    <div className="space-y-2 mt-3">
      {!historyReady && <p className={NOTICE}>Pending-transaction history is unavailable. Enable browser storage before sending this action.</p>}
      {wallet.account === null ? <PillButton variant="secondary" onClick={wallet.connect}>Connect wallet</PillButton> : <PillButton variant="secondary" disabled={busy || !owner || !historyReady || pending !== null || request === null || verified} onClick={() => { void run(false); }}>{label}</PillButton>}
      {wallet.account !== null && !owner && <p className={NOTICE}>Connect the owner&rsquo;s wallet to change this permission or funding.</p>}
      {check?.kind === "reverts" && <p className={BAD}>{check.name}: {check.message}</p>}
      {check?.kind === "unchecked" && <p className={NOTICE}>{check.message}</p>}
      {tx !== null && chainId !== null && <p><strong>{txLabel}</strong>: <TxLink chainId={chainId} hash={tx.hash} /> {tx.state === "Failed" ? "reverted; nothing changed." : verified ? "confirmed and checked." : "sent; the requested action is not verified yet. Do not send it again."}</p>}
      {pending !== null && <><p className={NOTICE}>Pending: {pending.label}</p><PillButton variant="secondary" disabled={busy} onClick={() => { void run(true); }}>Read this transaction again</PillButton></>}
      {verified && <p className={OK} role="status">The requested action was confirmed on chain.</p>}
      {verified && <PillButton variant="secondary" onClick={() => { setVerified(false); setTx(null); setCheck(null); }}>Prepare another transaction</PillButton>}
      {message !== null && <p className={NOTICE} role="status">{message}</p>}
    </div>
  );
}
