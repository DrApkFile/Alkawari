"use client";

import { useState } from "react";
import Link from "next/link";
import type { Address, EIP1193Provider, Hex } from "viem";
import { isAddressEqual } from "viem";
import { approveMatchesBudget } from "../lib/budget.ts";
import { tokenAmount } from "../lib/format.ts";
import type { VerifiedResponse } from "../lib/planApi.ts";
import { createdRuleId, readReceipt, RECEIPT_TIMEOUT_MS, type TxState } from "../lib/receipts.ts";
import { rememberRule } from "../lib/myRules.ts";
import { sendTx, switchToChain, type TxRequest } from "../lib/wallet.ts";
import { TxView } from "./TxView.tsx";

const RECHECK_TIMEOUT_MS = 5_000;

type Step = { readonly phase: "idle" } | { readonly phase: "signing" } | { readonly phase: "waiting"; readonly hash: Hex } | { readonly phase: "done"; readonly tx: TxState };

interface Props {
  readonly plan: VerifiedResponse;
  readonly provider: EIP1193Provider | null;
  readonly account: Address | null;
  readonly preflightPassed: boolean;
}

export function SignFlow({ plan, provider, account, preflightPassed }: Props) {
  const [approve, setApprove] = useState<Step>({ phase: "idle" });
  const [create, setCreate] = useState<Step>({ phase: "idle" });
  const [message, setMessage] = useState<string | null>(null);
  const budget = approveMatchesBudget(plan);
  const approveDone = plan.approve === null || (approve.phase === "done" && approve.tx.state === "Confirmed");
  const createTx = create.phase === "done" ? create.tx : null;
  const ruleId = createTx?.state === "Confirmed" ? createdRuleId(createTx.receipt, plan.executor, plan.owner) : null;
  const blocker =
    provider === null || account === null ? "Connect a wallet to sign."
    : !isAddressEqual(account, plan.owner) ? "The connected wallet is not the one this plan was made for. Plan again with this wallet."
    : !budget.ok ? budget.message
    : !preflightPassed ? "Signing is available once the pre-flight shows both steps would succeed."
    : null;

  async function send(tx: TxRequest, setStep: (step: Step) => void) {
    if (provider === null || account === null) return;
    setMessage(null);
    setStep({ phase: "signing" });
    const switched = await switchToChain(provider, tx.chainId);
    if (!switched.ok) {
      setMessage(switched.message);
      setStep({ phase: "idle" });
      return;
    }
    const sent = await sendTx(provider, account, tx);
    if (!sent.ok) {
      setMessage(sent.message);
      setStep({ phase: "idle" });
      return;
    }
    setStep({ phase: "waiting", hash: sent.value });
    const state = await readReceipt(tx.chainId, sent.value, RECEIPT_TIMEOUT_MS);
    setStep({ phase: "done", tx: state });
    remember(state);
  }

  function remember(state: TxState) {
    if (state.state !== "Confirmed") return;
    const created = createdRuleId(state.receipt, plan.executor, plan.owner);
    if (created !== null) rememberRule({ chainId: plan.actionChainId, ruleId: created.toString(), fromBlock: state.blockNumber.toString() });
  }

  async function recheck(state: TxState, setStep: (step: Step) => void) {
    const next = await readReceipt(plan.actionChainId, state.hash, RECHECK_TIMEOUT_MS);
    setStep({ phase: "done", tx: next });
    remember(next);
  }

  const canApprove = blocker === null && plan.approve !== null && (approve.phase === "idle" || (approve.phase === "done" && approve.tx.state === "Failed"));
  const canCreate = blocker === null && approveDone && (create.phase === "idle" || (create.phase === "done" && create.tx.state === "Failed"));

  const approveTx = plan.approve;

  return (
    <section className="panel" aria-labelledby="sign-title">
      <h2 id="sign-title">Sign</h2>
      {blocker !== null && <p className="muted">{blocker}</p>}
      {approveTx !== null && plan.approval !== null && (
        <div className="step">
          <p>
            1. Approve the executor <code>{plan.executor}</code> to take up to{" "}
            <strong>{tokenAmount(plan.approval.amount, plan.approval.decimals, plan.approval.symbol)}</strong>, the budget in the summary.
          </p>
          <button type="button" disabled={!canApprove} onClick={() => { void send(approveTx, setApprove); }}>Sign approve</button>
          <TxView chainId={plan.actionChainId} step={approve} onRecheck={(state) => { void recheck(state, setApprove); }} />
        </div>
      )}
      <div className="step">
        <p>{plan.approve === null ? "1." : "2."} Create the rule on {plan.actionChainName}.</p>
        <button type="button" disabled={!canCreate} onClick={() => { void send(plan.createRule, setCreate); }}>Sign create rule</button>
        <TxView chainId={plan.actionChainId} step={create} onRecheck={(state) => { void recheck(state, setCreate); }} />
      </div>
      {message !== null && <p className="error" role="alert">{message}</p>}
      {ruleId !== null && createTx !== null && createTx.state === "Confirmed" && (
        <p className="ok">
          Rule {ruleId.toString()} created.{" "}
          <Link href={`/rule/${plan.actionChainId}/${ruleId.toString()}?from=${createTx.blockNumber.toString()}`}>Follow it on chain</Link>
        </p>
      )}
      {createTx?.state === "Confirmed" && ruleId === null && <p className="error">The transaction confirmed but carried no RuleCreated event for your wallet.</p>}
    </section>
  );
}

export type { Step };
