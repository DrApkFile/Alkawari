"use client";

import { useState } from "react";
import Link from "next/link";
import { isAddressEqual } from "viem";
import { approveMatchesBudget } from "../../lib/budget.ts";
import { changeOutcome, confirmed, type StepState } from "../../lib/change/outcome.ts";
import { rememberRule } from "../../lib/myRules.ts";
import { deploymentOfRecord, rememberSigned, signedStore, type SignedRecord } from "../../lib/signedRules.ts";
import { CURRENT_DEPLOYMENT } from "../../lib/chains.ts";
import { ruleHref } from "../../lib/ruleParams.ts";
import { formatChainTime } from "../../lib/time.ts";
import { ReadBackCheck } from "../receipt/ReadBackCheck.tsx";
import { SequenceReportView, StepView } from "./StepView.tsx";
import { useChangeSigning, type ChangeTarget, type Wallet } from "./useChangeSigning.ts";

const busy = (step: StepState | null) => step !== null && (step.phase === "signing" || step.phase === "waiting");
const retryable = (step: StepState | null) =>
  step === null || step.phase === "idle" || step.phase === "declined" || (step.phase === "done" && step.tx.state === "Failed");

export function ChangeSigning({ target, wallet }: { readonly target: ChangeTarget; readonly wallet: Wallet }) {
  const { plan } = target;
  const [signed, setSigned] = useState<SignedRecord | null>(null);
  const flow = useChangeSigning(target, wallet, (tx, ruleId) => {
    const record: SignedRecord = {
      deployment: CURRENT_DEPLOYMENT, chainId: plan.actionChainId, ruleId: ruleId.toString(), summary: plan.summary, createRuleData: plan.createRule.data, notes: plan.notes,
      createTxHash: tx.hash, createdBlock: tx.blockNumber.toString(),
    };
    rememberRule({ deployment: CURRENT_DEPLOYMENT, chainId: plan.actionChainId, ruleId: ruleId.toString(), fromBlock: tx.blockNumber.toString() });
    rememberSigned(signedStore(), record);
    setSigned(record);
  });
  const { progress } = flow;
  const budget = approveMatchesBudget(plan);
  const blocker =
    wallet.provider === null || wallet.account === null ? "Connect the wallet that owns the rule to sign."
    : !isAddressEqual(wallet.account, plan.owner) ? "The connected wallet is not the rule's owner."
    : !budget.ok ? budget.message
    : !flow.passes ? "Signing is available once the pre-flight shows every step would succeed."
    : null;
  const inFlight = busy(progress.cancel) || busy(progress.approve) || busy(progress.create);
  const canStart = blocker === null && !inFlight && retryable(progress.cancel) && progress.cancel.phase !== "confirmedEarlier";
  const canSignNew = blocker === null && !inFlight && flow.cancelConfirmed && flow.due && (confirmed(progress.approve) || retryable(progress.approve)) && retryable(progress.create) && !confirmed(progress.create);
  const outcome = changeOutcome(progress);

  return (
    <section className="panel" aria-labelledby="change-sign-title">
      <h2 id="change-sign-title">Cancel the old rule, then create the new one</h2>
      <p className="notice">
        Order: the old rule is cancelled first, then the new one is created. Triggers between the two transactions are not handled by either rule.
        {target.startAt !== null && ` With "Start tomorrow" that gap lasts until you sign after ${formatChainTime(target.startAt)}.`}
      </p>
      <h3 className="small">Pre-flight: every step simulated in order from your wallet</h3>
      <SequenceReportView reports={flow.reports} checking={flow.checking} />
      <button type="button" className="secondary" disabled={flow.checking} onClick={() => { void flow.preflight(!flow.cancelConfirmed); }}>Check again</button>
      {blocker !== null && <p className="muted">{blocker}</p>}
      <div className="step">
        <p>1. Cancel rule {target.oldRuleId.toString()}.</p>
        <button type="button" className="danger" disabled={!canStart} onClick={() => { void flow.start(); }}>
          {target.startAt === null ? "Sign cancel, then the new rule" : "Sign cancel now"}
        </button>
        <StepView chainId={target.chainId} step={progress.cancel} onRecheck={(state) => { void flow.recheck("cancel", state); }} />
      </div>
      {progress.approve !== null && (
        <div className="step">
          <p>2. Approve the new budget.</p>
          <StepView chainId={plan.actionChainId} step={progress.approve} onRecheck={(state) => { void flow.recheck("approve", state); }} />
        </div>
      )}
      <div className="step">
        <p>{progress.approve === null ? "2." : "3."} Create the new rule on {plan.actionChainName}.</p>
        {flow.cancelConfirmed && !flow.due && target.startAt !== null && <p className="muted">Waiting for 00:00 UTC by chain time ({formatChainTime(target.startAt)}). This page checks the chain every 30 seconds.</p>}
        {flow.cancelConfirmed && flow.due && target.startAt !== null && !confirmed(progress.create) && <p className="ok" role="alert">It is past 00:00 UTC. You can sign the new rule now.</p>}
        <button type="button" disabled={!canSignNew} onClick={() => { void flow.signNewRule(); }}>Sign the new rule</button>
        <StepView chainId={plan.actionChainId} step={progress.create} onRecheck={(state) => { void flow.recheck("create", state); }} />
      </div>
      {outcome !== null && (
        <div className={outcome.tone === "ok" ? "ok" : outcome.tone === "bad" ? "panel refusal" : "notice"} role="status">
          <p><strong>{outcome.headline}</strong></p>
          {outcome.detail !== null && <p>{outcome.detail}</p>}
        </div>
      )}
      {signed !== null && <ReadBackCheck record={signed} />}
      {signed !== null && <p><Link href={ruleHref(deploymentOfRecord(signed), signed.chainId, signed.ruleId, signed.createdBlock, true)}>Open the new rule&rsquo;s receipt</Link></p>}
    </section>
  );
}
