"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RuleAbi } from "@alkawari/core";
import { browserStore } from "../../lib/addressBook.ts";
import { preflightClient } from "../../lib/clients.ts";
import { RULES_CHANGED } from "../../lib/myRules.ts";
import { runPreflight, type StepResult } from "../../lib/preflight.ts";
import { readReceipt, RECEIPT_TIMEOUT_MS, type TxState } from "../../lib/receipts.ts";
import { pendingAction, storeAction } from "../../lib/ruleActionStore.ts";
import { actionConfirmed, actionKey, allowedRuleActions, encodeRuleAction, type ActionTarget, type RuleAction, type SubmittedRuleAction } from "../../lib/ruleActions.ts";
import { sendTx, switchToChain } from "../../lib/wallet.ts";
import { readRuleSnapshot, type RuleSnapshot } from "../../lib/ruleSnapshot.ts";
import { useWallet } from "../useWallet.ts";

const RECHECK_TIMEOUT_MS = 5_000;

export function useRuleActions(target: ActionTarget, abi: RuleAbi) {
  const wallet = useWallet();
  const [snapshot, setSnapshot] = useState<RuleSnapshot | null>(null);
  const [submitted, setSubmitted] = useState<SubmittedRuleAction | null>(null);
  const [tx, setTx] = useState<TxState | null>(null);
  const [check, setCheck] = useState<StepResult | null>(null);
  const [lastAction, setLastAction] = useState<RuleAction | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(true);
  const [historyReady, setHistoryReady] = useState(false);
  const version = useRef(0);
  const active = useRef(false);
  const key = actionKey(target);

  const read = useCallback(async () => {
    return readRuleSnapshot(target, abi);
  }, [abi, target.chainId, target.executor, target.ruleId]);

  const receipt = useCallback(async (entry: SubmittedRuleAction, timeout: number) => {
    const generation = version.current;
    const result = await readReceipt(target.chainId, entry.hash, timeout);
    if (generation !== version.current) return;
    setTx(result.state === "Confirmed" ? { ...result, hash: result.receipt.transactionHash } : result);
    if (result.state === "Failed" || actionConfirmed(entry.action, target, result)) {
      setSnapshot(null);
      setSaved(storeAction(browserStore(), target, null));
      setSubmitted(null);
      window.dispatchEvent(new Event(RULES_CHANGED));
      const latest = await read();
      if (generation === version.current) setSnapshot(latest);
    }
  }, [target.chainId, target.executor, target.ruleId, read]);

  useEffect(() => {
    version.current += 1;
    const generation = version.current;
    setSnapshot(null);
    setSubmitted(null);
    setTx(null);
    setLastAction(null);
    setMessage(null);
    const pending = pendingAction(browserStore(), target);
    setSaved(pending.kind !== "unavailable");
    setHistoryReady(pending.kind !== "unavailable");
    if (pending.kind === "found") {
      setLastAction(pending.submitted.action);
      setSubmitted(pending.submitted);
      setTx({ state: "UNKNOWN", hash: pending.submitted.hash });
    }
    read().then((value) => { if (generation === version.current) setSnapshot(value); }, () => { if (generation === version.current) setMessage("Could not read this rule. No action is available until the chain can be checked."); });
    if (pending.kind === "found") void receipt(pending.submitted, RECHECK_TIMEOUT_MS).catch(() => { if (generation === version.current) setMessage("The transaction was read, but the latest rule could not be refreshed. Read again before acting."); });
    return () => { version.current += 1; };
  }, [key, read, receipt, wallet.account]);

  async function perform(action: RuleAction) {
    const { account, provider } = wallet;
    if (account === null || provider === null || active.current || submitted !== null || !historyReady) return;
    const generation = version.current;
    active.current = true;
    setBusy(true);
    setMessage(null);
    setTx(null);
    setLastAction(action);
    try {
      const pending = pendingAction(browserStore(), target);
      if (pending.kind === "unavailable") { setHistoryReady(false); setSaved(false); return; }
      if (pending.kind === "found") { setSubmitted(pending.submitted); setLastAction(pending.submitted.action); setTx({ state: "UNKNOWN", hash: pending.submitted.hash }); return; }
      const current = await read();
      if (generation !== version.current) return;
      setSnapshot(current);
      if (!allowedRuleActions(current.rule, account, current.now).includes(action)) {
        setMessage("This wallet cannot perform that action in the rule's current state. Nothing was sent.");
        return;
      }
      const request = encodeRuleAction(action, target);
      const report = await runPreflight(preflightClient(target.chainId), account, null, request);
      if (generation !== version.current) return;
      setCheck(report.createRule);
      if (report.createRule.kind !== "passes") return;
      const switched = await switchToChain(provider, target.chainId);
      if (generation !== version.current) return;
      const sent = switched.ok ? await sendTx(provider, account, request) : switched;
      if (!sent.ok) { if (generation === version.current) setMessage(sent.message); return; }
      const entry = { action, hash: sent.value, account };
      const persisted = storeAction(browserStore(), target, entry);
      if (generation !== version.current) return;
      setSaved(persisted);
      setSubmitted(entry);
      setTx({ state: "UNKNOWN", hash: sent.value });
      await receipt(entry, RECEIPT_TIMEOUT_MS);
    } catch {
      if (generation === version.current) setMessage("Could not finish checking the action. If a transaction is shown, read that transaction before doing anything else.");
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  async function refresh() {
    if (active.current) return;
    const generation = version.current;
    active.current = true;
    setBusy(true);
    setMessage(null);
    try {
      if (!historyReady) setHistoryReady(pendingAction(browserStore(), target).kind !== "unavailable");
      if (submitted !== null) await receipt(submitted, RECHECK_TIMEOUT_MS);
      else {
        const latest = await read();
        if (generation === version.current) setSnapshot(latest);
      }
    } catch {
      if (generation === version.current) setMessage("Could not read the rule or transaction. Nothing new was sent; try reading again.");
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  return { wallet, snapshot, submitted, tx, check, lastAction, message, busy, saved, historyReady, perform, refresh };
}
