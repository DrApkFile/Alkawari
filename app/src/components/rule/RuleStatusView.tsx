"use client";

import { useMemo } from "react";
import { chainInfo, deploymentFor, LASNA_CHAIN_ID } from "../../lib/chains.ts";
import type { ChainCursor } from "../../lib/status/ruleScanner.ts";
import { executorComplete } from "../../lib/status/ruleScanner.ts";
import { formatChainTime } from "../../lib/time.ts";
import { Dash } from "../TxLink.tsx";
import { ChangeRule } from "../change/ChangeRule.tsx";
import { RuleControls } from "./RuleControls.tsx";
import { RuleHealth } from "./RuleHealth.tsx";
import { TelegramAlerts } from "../TelegramAlerts.tsx";
import { Timeline } from "./Timeline.tsx";
import { useRuleStatus } from "./useRuleStatus.ts";
import { Panel } from "../ui/Panel.tsx";
import { PillButton } from "../ui/PillButton.tsx";
import { ERROR, FACTS, H2, MUTED_SMALL, NOTICE } from "../ui/styles.ts";

interface Props {
  readonly deployment: number;
  readonly chainId: number;
  readonly ruleId: bigint;
  readonly fromHint: bigint | null;
  readonly botServiceUrl: string | null;
}

function Range({ cursor }: { readonly cursor: ChainCursor | null }) {
  if (cursor === null || cursor.scannedFrom === null || cursor.scannedTo === null) return <Dash />;
  return <>{cursor.scannedFrom.toString()} to {cursor.scannedTo.toString()}{cursor.ok ? "" : " (a read failed; later blocks not scanned)"}</>;
}

export function RuleStatusView({ deployment: deploymentId, chainId, ruleId, fromHint, botServiceUrl }: Props) {
  const deployment = useMemo(() => deploymentFor(deploymentId, chainId), [deploymentId, chainId]);
  const ref = useMemo(() => (deployment === null ? null : { deployment: deployment.deployment, chainId, executor: deployment.executor, ruleId }), [deployment, chainId, ruleId]);
  const view = useRuleStatus(ref, fromHint);
  const chainName = chainInfo(chainId)?.name ?? `chain ${chainId}`;

  if (deployment === null) return <p className={`${ERROR} my-4`} role="alert">Alkawari deployment {deploymentId} has no executor on chain {chainId}. Nothing to show.</p>;
  const status = view.status;
  const complete = view.scanner === null ? false : executorComplete(view.scanner);
  const createdTx = view.scanner?.events.find((event) => event.name === "RuleCreated")?.txHash ?? null;

  return (
    <>
      <Panel labelledBy="status-title">
        <h2 id="status-title" className={H2}>Rule {ruleId.toString()} on {chainName}, deployment {deployment.deployment}{deployment.current ? "" : " (previous deployment)"}</h2>
        {view.stale && <p className={NOTICE} role="status">Stale: the last refresh failed ({view.error}). Showing what was read before.</p>}
        {!view.stale && view.error !== null && <p className={`${ERROR} my-2`} role="alert">Could not read the chain: {view.error}</p>}
        <dl className={FACTS}>
          <dt>Rule</dt>
          <dd>{status?.lifecycle ?? <Dash />}</dd>
          <dt>Reactive engine</dt>
          <dd>{status?.watching ?? <Dash />}</dd>
          <dt>Expires</dt>
          <dd>{status?.expiresAt == null ? <Dash /> : formatChainTime(status.expiresAt)}</dd>
          <dt>Runs seen</dt>
          <dd>{status === null ? <Dash /> : `${status.counts.executed} executed, ${status.counts.refused} refused, ${status.counts.alerts} alerts, ${status.counts.failures} failed callbacks`}</dd>
          <dt>{chainName} blocks read</dt>
          <dd><Range cursor={view.scanner?.executor ?? null} /></dd>
          <dt>Lasna blocks read</dt>
          <dd><Range cursor={view.scanner?.engine ?? null} /></dd>
          <dt>Last read</dt>
          <dd>{view.lastReadAt === null ? <Dash /> : view.lastReadAt.toLocaleTimeString()}{view.busy ? " (reading…)" : ""}</dd>
        </dl>
        <p className={`${MUTED_SMALL} my-3`}>Everything here comes from events on the chains, read in chunks. Counts cover only the blocks read.</p>
        <div className="flex flex-wrap gap-2">
          <PillButton variant="secondary" disabled={view.busy} onClick={view.reload}>Refresh now</PillButton>
          {!complete && view.scanner !== null && (
            <PillButton variant="secondary" disabled={view.busy} onClick={view.loadOlder}>Read older blocks</PillButton>
          )}
        </div>
      </Panel>
      <Timeline title={`On ${chainName}`} rows={status?.executorTimeline ?? null} />
      <Timeline title={`On ${chainInfo(LASNA_CHAIN_ID)?.name ?? "Reactive Lasna"} (the engine)`} rows={status?.engineTimeline ?? null} />
      <RuleHealth key={`health:${deploymentId}:${chainId}:${ruleId.toString()}`} target={deployment} ruleId={ruleId} />
      <ChangeRule chainId={chainId} executor={deployment.executor} abi={deployment.abi} ruleId={ruleId} createTx={createdTx} lifecycle={status?.lifecycle ?? null} />
      <RuleControls key={`controls:${deploymentId}:${chainId}:${ruleId.toString()}`} target={{ chainId, executor: deployment.executor, ruleId }} abi={deployment.abi} />
      <TelegramAlerts botServiceUrl={botServiceUrl} />
    </>
  );
}
