"use client";

import { useEffect, useMemo, useState } from "react";
import { summarySha256 } from "@alkawari/core";
import { chainInfo, deploymentFor, LASNA_CHAIN_ID } from "../../lib/chains.ts";
import { findSigned, signedStore, type SignedRecord } from "../../lib/signedRules.ts";
import { Dash, TxLink } from "../TxLink.tsx";
import { Timeline } from "../rule/Timeline.tsx";
import { useRuleStatus } from "../rule/useRuleStatus.ts";
import { ChainRulePanel } from "./ChainRulePanel.tsx";
import { ReadBackCheck } from "./ReadBackCheck.tsx";

interface Props {
  readonly deployment: number;
  readonly chainId: number;
  readonly ruleId: bigint;
  readonly fromHint: bigint | null;
}

type Signed = { readonly phase: "loading" } | { readonly phase: "found"; readonly record: SignedRecord } | { readonly phase: "none" } | { readonly phase: "unreadable" };

function SignedPanel({ signed }: { readonly signed: Signed }) {
  if (signed.phase === "loading") return <section className="panel"><h2>What you signed</h2><p><Dash /></p></section>;
  if (signed.phase !== "found") {
    return (
      <section className="panel" aria-labelledby="signed-title">
        <h2 id="signed-title">What you signed</h2>
        <p className="notice">
          {signed.phase === "unreadable" ? "This browser's record of signed rules could not be read." : "This browser has no record of signing this rule."}{" "}
          A signed summary is kept only in the browser that created the rule, so there is nothing here to compare with the chain.
        </p>
      </section>
    );
  }
  return (
    <section className="panel promise" aria-labelledby="signed-title">
      <h2 id="signed-title">What you signed</h2>
      <p className="summary">{signed.record.summary}</p>
      <dl className="facts">
        <dt>SHA-256</dt>
        <dd><code>{summarySha256(signed.record.summary)}</code></dd>
        <dt>Created in</dt>
        <dd><TxLink chainId={signed.record.chainId} hash={signed.record.createTxHash} /> (block {signed.record.createdBlock})</dd>
      </dl>
      <p className="muted small">The fingerprint is the SHA-256 of the summary&rsquo;s UTF-8 bytes, exactly as shown above.</p>
    </section>
  );
}

export function ReceiptView({ deployment: deploymentId, chainId, ruleId, fromHint }: Props) {
  const deployment = useMemo(() => deploymentFor(deploymentId, chainId), [deploymentId, chainId]);
  const ref = useMemo(() => (deployment === null ? null : { deployment: deployment.deployment, chainId, executor: deployment.executor, ruleId }), [deployment, chainId, ruleId]);
  const view = useRuleStatus(ref, fromHint);
  const [signed, setSigned] = useState<Signed>({ phase: "loading" });
  const chainName = chainInfo(chainId)?.name ?? `chain ${chainId}`;

  useEffect(() => {
    const found = findSigned(signedStore(), deploymentId, chainId, ruleId);
    setSigned(found === "unreadable" ? { phase: "unreadable" } : found === null ? { phase: "none" } : { phase: "found", record: found });
  }, [deploymentId, chainId, ruleId]);

  if (deployment === null) return <p className="error">Alkawari deployment {deploymentId} has no executor on chain {chainId}. Nothing to show.</p>;
  const created = view.scanner?.events.find((event) => event.name === "RuleCreated") ?? null;
  const status = view.status;

  return (
    <>
      <SignedPanel signed={signed} />
      {signed.phase === "found" && <ReadBackCheck record={signed.record} />}
      <ChainRulePanel deployment={deploymentId} chainId={chainId} ruleId={ruleId} createTx={signed.phase === "found" ? signed.record.createTxHash : created?.txHash ?? null} />
      <section className="panel" aria-labelledby="runs-title">
        <h2 id="runs-title">Rule {ruleId.toString()} on {chainName}: every run</h2>
        {view.stale && <p className="notice" role="status">Stale: the last refresh failed ({view.error}). Showing what was read before.</p>}
        {!view.stale && view.error !== null && <p className="error" role="alert">Could not read the chain: {view.error}</p>}
        <dl className="facts">
          <dt>Creation (from chain events)</dt>
          <dd>{created === null ? <Dash /> : <TxLink chainId={created.chainId} hash={created.txHash} />}</dd>
          <dt>Rule</dt>
          <dd>{status?.lifecycle ?? <Dash />}</dd>
          <dt>Runs seen</dt>
          <dd>{status === null ? <Dash /> : `${status.counts.executed} executed, ${status.counts.refused} refused, ${status.counts.alerts} alerts, ${status.counts.failures} failed callbacks`}</dd>
        </dl>
        <p className="muted small">Counts cover only the blocks read so far; the rule page can read older blocks.</p>
      </section>
      <Timeline title={`On ${chainName}`} rows={status?.executorTimeline ?? null} />
      <Timeline title={`On ${chainInfo(LASNA_CHAIN_ID)?.name ?? "Reactive Lasna"} (the engine)`} rows={status?.engineTimeline ?? null} />
    </>
  );
}
