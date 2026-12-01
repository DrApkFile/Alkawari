"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { encodeFunctionData, type Address, type EIP1193Provider } from "viem";
import { CANCEL_RULE_ABI } from "../../lib/abi.ts";
import { browserStore } from "../../lib/addressBook.ts";
import { publicClient } from "../../lib/clients.ts";
import { confirmed, type ChangeProgress, type StepState } from "../../lib/change/outcome.ts";
import { clearPending, savePending } from "../../lib/change/pending.ts";
import { liveSequenceClient, runSequencePreflight, sequencePasses, type SequenceReport, type SequenceStep } from "../../lib/change/sequencePreflight.ts";
import type { VerifiedResponse } from "../../lib/planApi.ts";
import { createdRuleId, readReceipt, RECEIPT_TIMEOUT_MS, type TxState } from "../../lib/receipts.ts";
import { sendTx, switchToChain, type TxRequest } from "../../lib/wallet.ts";

export const DUE_POLL_MS = 30_000;
const RECHECK_MS = 5_000;
export const SIGN_NOW = 0n;

export interface ChangeTarget {
  readonly chainId: number;
  readonly executor: Address;
  readonly oldRuleId: bigint;
  readonly plan: VerifiedResponse;
  readonly startAt: bigint | null;
  readonly cancelledEarlier: boolean;
}

export interface Wallet {
  readonly provider: EIP1193Provider | null;
  readonly account: Address | null;
}

type Confirmed = Extract<TxState, { state: "Confirmed" }>;

function stepGroups(target: ChangeTarget, cancelTx: TxRequest, includeCancel: boolean) {
  const { plan } = target;
  const fresh: SequenceStep[] = [...(plan.approve === null ? [] : [{ name: "approve" as const, tx: plan.approve }]), { name: "create", tx: plan.createRule }];
  if (!includeCancel) return [{ chainId: plan.actionChainId, steps: fresh }];
  const cancel: SequenceStep = { name: "cancel", tx: cancelTx };
  if (target.chainId === plan.actionChainId) return [{ chainId: target.chainId, steps: [cancel, ...fresh] }];
  return [{ chainId: target.chainId, steps: [cancel] }, { chainId: plan.actionChainId, steps: fresh }];
}

export function useChangeSigning(given: ChangeTarget, wallet: Wallet, onCreated: (tx: Confirmed, ruleId: bigint) => void) {
  const { chainId, executor, oldRuleId, plan, startAt, cancelledEarlier } = given;
  const target = useMemo<ChangeTarget>(
    () => ({ chainId, executor, oldRuleId, plan, startAt, cancelledEarlier }),
    [chainId, executor, oldRuleId, plan, startAt, cancelledEarlier],
  );
  const cancelTx = useMemo<TxRequest>(() => ({
    chainId: target.chainId,
    to: target.executor,
    data: encodeFunctionData({ abi: CANCEL_RULE_ABI, functionName: "cancelRule", args: [target.oldRuleId] }),
  }), [target.chainId, target.executor, target.oldRuleId]);
  const [cancel, setCancel] = useState<StepState>(target.cancelledEarlier ? { phase: "confirmedEarlier" } : { phase: "idle" });
  const [approve, setApprove] = useState<StepState | null>(plan.approve === null ? null : { phase: "idle" });
  const [create, setCreate] = useState<StepState>({ phase: "idle" });
  const [reports, setReports] = useState<readonly SequenceReport[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [due, setDue] = useState(target.startAt === null);
  const [newRuleId, setNewRuleId] = useState<bigint | null>(null);
  const cancelConfirmed = confirmed(cancel);

  const preflight = useCallback(async (includeCancel: boolean) => {
    const account = wallet.account;
    if (account === null) return;
    setChecking(true);
    setReports(null);
    const groups = stepGroups(target, cancelTx, includeCancel);
    setReports(await Promise.all(groups.map((group) => runSequencePreflight(liveSequenceClient(group.chainId), account, group.steps))));
    setChecking(false);
  }, [wallet.account, target, cancelTx]);

  useEffect(() => {
    void preflight(!target.cancelledEarlier);
  }, [preflight, target.cancelledEarlier]);

  useEffect(() => {
    if (target.startAt === null || due || !cancelConfirmed) return;
    const startAt = target.startAt;
    const check = () => {
      publicClient(plan.actionChainId).getBlock({ blockTag: "latest" }).then((block) => {
        if (block.timestamp < startAt) return;
        setDue(true);
        document.title = "Alkawari: sign your new rule";
        void preflight(false);
      }, () => undefined);
    };
    check();
    const timer = setInterval(check, DUE_POLL_MS);
    return () => { clearInterval(timer); };
  }, [target.startAt, due, cancelConfirmed, plan.actionChainId, preflight]);

  async function send(tx: TxRequest, setStep: (step: StepState) => void): Promise<TxState | null> {
    const { provider, account } = wallet;
    if (provider === null || account === null) return null;
    setStep({ phase: "signing" });
    const switched = await switchToChain(provider, tx.chainId);
    const sent = switched.ok ? await sendTx(provider, account, tx) : switched;
    if (!sent.ok) {
      setStep({ phase: "declined", message: sent.message });
      return null;
    }
    setStep({ phase: "waiting", hash: sent.value });
    const state = await readReceipt(tx.chainId, sent.value, RECEIPT_TIMEOUT_MS);
    setStep({ phase: "done", tx: state });
    return state;
  }

  function finish(created: Confirmed) {
    const ruleId = createdRuleId(created.receipt, plan.executor, plan.owner);
    setNewRuleId(ruleId);
    if (ruleId === null) return;
    clearPending(browserStore(), target.chainId, target.oldRuleId);
    onCreated(created, ruleId);
  }

  async function signNewRule() {
    if (plan.approve !== null && !confirmed(approve)) {
      const approved = await send(plan.approve, setApprove);
      if (approved?.state !== "Confirmed") {
        void preflight(false);
        return;
      }
    }
    const created = await send(plan.createRule, setCreate);
    if (created?.state === "Confirmed") finish(created);
    else void preflight(false);
  }

  async function start() {
    const cancelled = await send(cancelTx, setCancel);
    if (cancelled?.state !== "Confirmed") return;
    savePending(browserStore(), { chainId: target.chainId, oldRuleId: target.oldRuleId.toString(), startAt: (target.startAt ?? SIGN_NOW).toString(), plan });
    if (target.startAt === null) await signNewRule();
  }

  async function recheck(step: "cancel" | "approve" | "create", state: TxState) {
    const chainId = step === "cancel" ? target.chainId : plan.actionChainId;
    const next = await readReceipt(chainId, state.hash, RECHECK_MS);
    const setStep = step === "cancel" ? setCancel : step === "approve" ? setApprove : setCreate;
    setStep({ phase: "done", tx: next });
    if (step === "create" && next.state === "Confirmed") finish(next);
  }

  const progress: ChangeProgress = { cancel, approve, create, startAt: target.startAt, newRuleId };
  const passes = reports !== null && reports.every(sequencePasses);
  return { progress, reports, checking, passes, due, cancelConfirmed, preflight, start, signNewRule, recheck };
}
