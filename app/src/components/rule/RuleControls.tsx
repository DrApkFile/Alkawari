"use client";

import { isAddressEqual } from "viem";
import type { RuleAbi } from "@alkawari/core";
import { ACTION_LABELS, actionStateMatches, allowedRuleActions, type ActionTarget } from "../../lib/ruleActions.ts";
import { Panel } from "../ui/Panel.tsx";
import { PillButton } from "../ui/PillButton.tsx";
import { H2, MUTED, MUTED_SMALL } from "../ui/styles.ts";
import { RuleActionFeedback } from "./RuleActionFeedback.tsx";
import { useRuleActions } from "./useRuleActions.ts";

export function RuleControls({ target, abi }: { readonly target: ActionTarget; readonly abi: RuleAbi }) {
  const view = useRuleActions(target, abi);
  const snapshot = view.snapshot;
  const owner = snapshot !== null && view.wallet.account !== null && isAddressEqual(snapshot.rule.owner, view.wallet.account);
  const actions = snapshot === null ? [] : allowedRuleActions(snapshot.rule, view.wallet.account, snapshot.now);
  const stateCaughtUp = view.tx?.state !== "Confirmed" || view.lastAction === null || (snapshot !== null && (snapshot.blockNumber > view.tx.blockNumber || (snapshot.blockNumber === view.tx.blockNumber && actionStateMatches(view.lastAction, snapshot.rule))));
  return (
    <Panel labelledBy="controls-title">
      <h2 id="controls-title" className={H2}>Manage this promise</h2>
      <p className={`${MUTED} mb-3`}>Pause stops payments and alerts until you resume. Cancel stops this rule for good. Every action is simulated before your wallet asks you to sign.</p>
      {snapshot?.rule.cancelled && <p className={MUTED}>This rule is cancelled. It can&rsquo;t run again.</p>}
      {view.wallet.account === null ? <PillButton variant="secondary" disabled={view.wallet.connecting} onClick={view.wallet.connect}>Connect wallet to manage this rule</PillButton> : (
        <>
          {snapshot !== null && !owner && <p className={MUTED_SMALL}>Connect the wallet that owns this rule to manage it: <span className="wrap-anywhere">{snapshot.rule.owner}</span>.</p>}
          <div className="flex flex-wrap gap-2">
            {actions.map((action) => <PillButton key={action} variant={action === "cancel" ? "danger" : "secondary"} disabled={view.busy || view.submitted !== null || !stateCaughtUp || !view.historyReady} onClick={() => { void view.perform(action); }}>{ACTION_LABELS[action]}</PillButton>)}
            <PillButton variant="secondary" disabled={view.busy} onClick={() => { void view.refresh(); }}>Read rule state again</PillButton>
          </div>
          {snapshot === null && <p className={MUTED_SMALL}>Waiting for the rule state. Signing is unavailable until it can be checked.</p>}
          {!view.historyReady && <p className={MUTED_SMALL}>This browser&rsquo;s pending-transaction history could not be read. Enable browser storage and read the rule again before signing another action.</p>}
          {!stateCaughtUp && <p className={MUTED_SMALL}>The action confirmed, but this RPC has not shown the updated rule yet. Read its state again before signing another action.</p>}
        </>
      )}
      <p className={`${MUTED_SMALL} mt-3`}>Pausing does not close the engine subscription. Watching fees and refused callbacks can continue until cancellation is processed.</p>
      <RuleActionFeedback target={target} action={view.lastAction} tx={view.tx} check={view.check} saved={view.saved} message={view.message} busy={view.busy} refresh={view.refresh} />
    </Panel>
  );
}
