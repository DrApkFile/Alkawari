"use client";

import { useMemo } from "react";
import { chainInfo, deploymentFor, LASNA_CHAIN_ID } from "../../lib/chains.ts";
import type { ChainCursor } from "../../lib/status/ruleScanner.ts";
import { executorComplete } from "../../lib/status/ruleScanner.ts";
import { formatChainTime } from "../../lib/time.ts";
import { Dash } from "../TxLink.tsx";
import { ChangeRule } from "../change/ChangeRule.tsx";
import { CancelRule } from "./CancelRule.tsx";
import { TelegramAlerts } from "../TelegramAlerts.tsx";
import { Timeline } from "./Timeline.tsx";
import { useRuleStatus } from "./useRuleStatus.ts";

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

  if (deployment === null) return <p className="error">Alkawari deployment {deploymentId} has no executor on chain {chainId}. Nothing to show.</p>;
  const status = view.status;
  const complete = view.scanner === null ? false : executorComplete(view.scanner);
  const createdTx = view.scanner?.events.find((event) => event.name === "RuleCreated")?.txHash ?? null;

  return (
    <>
      <section className="panel" aria-labelledby="status-title">
        <h2 id="status-title">Rule {ruleId.toString()} on {chainName}, deployment {deployment.deployment}{deployment.current ? "" : " (previous deployment)"}</h2>
        {view.stale && <p className="notice" role="status">Stale: the last refresh failed ({view.error}). Showing what was read before.</p>}
        {!view.stale && view.error !== null && <p className="error" role="alert">Could not read the chain: {view.error}</p>}
        <dl className="facts">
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
        <p className="muted small">Everything here comes from events on the chains, read in chunks. Counts cover only the blocks read.</p>
        <button type="button" className="secondary" disabled={view.busy} onClick={view.reload}>Refresh now</button>{" "}
        {!complete && view.scanner !== null && (
          <button type="button" className="secondary" disabled={view.busy} onClick={view.loadOlder}>Read older blocks</button>
        )}
      </section>
      <Timeline title={`On ${chainName}`} rows={status?.executorTimeline ?? null} />
      <Timeline title={`On ${chainInfo(LASNA_CHAIN_ID)?.name ?? "Reactive Lasna"} (the engine)`} rows={status?.engineTimeline ?? null} />
      <ChangeRule chainId={chainId} executor={deployment.executor} abi={deployment.abi} ruleId={ruleId} createTx={createdTx} lifecycle={status?.lifecycle ?? null} />
      <CancelRule chainId={chainId} executor={deployment.executor} ruleId={ruleId} cancelled={status?.lifecycle === "Cancelled"} />
      <TelegramAlerts botServiceUrl={botServiceUrl} />
    </>
  );
}
