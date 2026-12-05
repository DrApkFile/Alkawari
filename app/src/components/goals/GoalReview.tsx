"use client";

import { useEffect, useState } from "react";
import { encodeFunctionData, erc20Abi, isAddressEqual, parseEventLogs, type TransactionReceipt } from "viem";
import { GOALS_ABI, encodeGoals } from "@alkawari/core/goals";
import type { GoalReview as Review } from "../../lib/goals/api.ts";
import { GOALS_CHANGED, confirmsGoalAction, goalWalletScope } from "../../lib/goals/actions.ts";
import { downloadGoalReview } from "../../lib/goals/reviews.ts";
import { confirmsAllowance } from "../../lib/funding.ts";
import { publicClient } from "../../lib/clients.ts";
import { browserStore } from "../../lib/addressBook.ts";
import { readWalletCalls } from "../../lib/walletCallStore.ts";
import { useWallet } from "../useWallet.ts";
import { WalletCallButton } from "../wallet/WalletCallButton.tsx";
import { Panel } from "../ui/Panel.tsx";
import { PillButton } from "../ui/PillButton.tsx";
import { H2, MUTED_SMALL, NOTICE, OK, SUMMARY } from "../ui/styles.ts";

export function GoalReview({ review, saved }: { readonly review: Review; readonly saved: boolean }) {
  const wallet = useWallet();
  const [approved, setApproved] = useState(false);
  const [created, setCreated] = useState<bigint | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [allowanceMessage, setAllowanceMessage] = useState<string | null>(null);
  const plan = review.checked.plan;
  const target = plan.deployment;
  const create = encodeGoals(review.checked);
  const scope = goalWalletScope(plan.chainId, target?.executor ?? "undeployed", plan.owner);
  useEffect(() => {
    let alive = true;
    setApproved(false);
    setAllowanceMessage(null);
    if (target === null) return;
    publicClient(plan.chainId).readContract({ address: plan.token, abi: erc20Abi, functionName: "allowance", args: [plan.owner, target.executor] }).then((amount) => {
      if (!alive) return;
      const journal = readWalletCalls(browserStore());
      if (amount === plan.approval && journal.ok && !journal.calls.some((call) => call.scope === `${scope}:approve`)) { setApproved(true); setAllowanceMessage("The current allowance already matches the reviewed total."); }
    }, () => { if (alive) setAllowanceMessage("Could not read the existing allowance. No sufficient token permission is assumed."); });
    return () => { alive = false; };
  }, [plan.chainId, plan.token, plan.owner, plan.approval, target?.executor, scope]);
  const changed = () => { window.dispatchEvent(new Event(GOALS_CHANGED)); };
  function completed(receipt: TransactionReceipt) {
    if (target === null) return;
    const event = parseEventLogs({ abi: GOALS_ABI, eventName: "GoalPlanCreated", logs: receipt.logs }).find((log) => isAddressEqual(log.address, target.executor) && isAddressEqual(log.args.owner, plan.owner) && log.args.summaryHash === review.checked.summaryHash);
    if (event !== undefined) setCreated(event.args.planId);
    changed();
  }
  const owner = wallet.account !== null && isAddressEqual(wallet.account, plan.owner);
  const approve = target === null || !accepted || !owner ? null : { chainId: plan.chainId, to: plan.token, data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [target.executor, plan.approval] }) };
  function approvedReceipt(receipt: TransactionReceipt) {
    if (target === null) return;
    const matches = parseEventLogs({ abi: erc20Abi, eventName: "Approval", logs: receipt.logs }).some((log) => isAddressEqual(log.address, plan.token) && isAddressEqual(log.args.owner, plan.owner) && isAddressEqual(log.args.spender, target.executor) && log.args.value === plan.approval);
    if (matches) setApproved(true);
  }
  return <Panel labelledBy="goals-review-title" tone="promise" testId="goals-review">
    <h2 id="goals-review-title" className={H2}>Checked goals: summary written by code</h2>
    <p className={`${MUTED_SMALL} mb-3`}>The model proposed the entries. Code checked the recipients, order and limits and wrote every term below. Funds stay in your wallet until an eligible payment settles.</p>
    <p className={`${SUMMARY} whitespace-pre-line`}>{review.checked.summary}</p>
    <p className={`${MUTED_SMALL} mt-3 wrap-anywhere`}>Reviewed summary SHA-256: {review.checked.summaryHash}</p>
    {!saved && <p className={NOTICE}>This browser could not save the review. Download a copy before signing so you can compare it with the chain later.</p>}
    <PillButton variant="secondary" onClick={() => { downloadGoalReview(review); }}>Download goals review</PillButton>
    {target === null ? <p className={`${NOTICE} mt-4`}>Goals contracts are not deployed yet. This is a checked draft; transaction signing is unavailable.</p> : <>
      <label className="flex gap-2 items-start text-sm mt-4"><input type="checkbox" checked={accepted} onChange={(event) => { setAccepted(event.target.checked); }} className="mt-1" /><span>I reviewed the priority order, exact targets, shared allowance, budget, balance floor and testnet network.</span></label>
      {!owner && <p className={NOTICE}>Connect the wallet named in this review, then plan again for that wallet before signing.</p>}
      {allowanceMessage !== null && <p className={MUTED_SMALL}>{allowanceMessage}</p>}
      <WalletCallButton scope={`${scope}:approve`} account={plan.owner} label="Approve the reviewed goals allowance" request={approved ? null : approve} confirm={confirmsAllowance} onConfirmed={approvedReceipt} />
      <WalletCallButton scope={`${scope}:create`} account={plan.owner} label="Create this goals plan" request={approved && accepted && owner && created === null ? create : null} confirm={confirmsGoalAction} onConfirmed={completed} />
      {created !== null && <p className={`${OK} mt-3`}>The goals plan was created on chain. <a className="underline" href={`/goals/${plan.chainId}/${created.toString()}`}>Open its progress and chain receipt</a>.</p>}
    </>}
  </Panel>;
}
