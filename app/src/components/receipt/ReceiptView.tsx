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
import { PortableReceipt } from "./PortableReceipt.tsx";
import { Panel } from "../ui/Panel.tsx";
import { CODE, ERROR, FACTS, H2, MUTED_SMALL, NOTICE, SUMMARY } from "../ui/styles.ts";

interface Props {
  readonly deployment: number;
  readonly chainId: number;
  readonly ruleId: bigint;
  readonly fromHint: bigint | null;
}

type Signed = { readonly phase: "loading" } | { readonly phase: "found"; readonly record: SignedRecord } | { readonly phase: "none" } | { readonly phase: "unreadable" };

function SignedPanel({ signed }: { readonly signed: Signed }) {
  if (signed.phase === "loading") return <Panel><h2 className={H2}>What you signed</h2><p><Dash /></p></Panel>;
  if (signed.phase !== "found") {
    return (
      <Panel labelledBy="signed-title">
        <h2 id="signed-title" className={H2}>What you signed</h2>
        <p className={NOTICE}>
          {signed.phase === "unreadable" ? "This browser's record of signed rules could not be read." : "This browser has no record of signing this rule."}{" "}
          You can check an exported receipt file below. A file can be compared with the chain, but does not prove who approved its wording.
        </p>
      </Panel>
    );
  }
  return (
    <Panel tone="promise" labelledBy="signed-title">
      <h2 id="signed-title" className={H2}>What you signed</h2>
      <p className={SUMMARY}>{signed.record.summary}</p>
      <dl className={FACTS}>
        <dt>SHA-256</dt>
        <dd><code className={CODE}>{summarySha256(signed.record.summary)}</code></dd>
        <dt>Created in</dt>
        <dd><TxLink chainId={signed.record.chainId} hash={signed.record.createTxHash} /> (block {signed.record.createdBlock})</dd>
      </dl>
      <p className={`${MUTED_SMALL} mt-3`}>The fingerprint is the SHA-256 of the summary&rsquo;s UTF-8 bytes, exactly as shown above.</p>
    </Panel>
  );
}

export function ReceiptView({ deployment: deploymentId, chainId, ruleId, fromHint }: Props) {
  const deployment = useMemo(() => deploymentFor(deploymentId, chainId), [deploymentId, chainId]);
  const ref = useMemo(() => (deployment === null ? null : { deployment: deployment.deployment, chainId, executor: deployment.executor, ruleId }), [deployment, chainId, ruleId]);
  const view = useRuleStatus(ref, fromHint);
  const context = `${deploymentId}:${chainId}:${ruleId.toString()}`;
  const [stored, setStored] = useState<{ readonly context: string; readonly signed: Signed } | null>(null);
  const signed: Signed = stored?.context === context ? stored.signed : { phase: "loading" };
  const chainName = chainInfo(chainId)?.name ?? `chain ${chainId}`;

  useEffect(() => {
    const found = findSigned(signedStore(), deploymentId, chainId, ruleId);
    setStored({ context, signed: found === "unreadable" ? { phase: "unreadable" } : found === null ? { phase: "none" } : { phase: "found", record: found } });
  }, [context, deploymentId, chainId, ruleId]);

  if (deployment === null) return <p className={`${ERROR} my-4`} role="alert">Alkawari deployment {deploymentId} has no executor on chain {chainId}. Nothing to show.</p>;
  const created = view.scanner?.events.find((event) => event.name === "RuleCreated") ?? null;
  const status = view.status;

  return (
    <>
      <SignedPanel signed={signed} />
      {signed.phase === "found" && <ReadBackCheck key={`readback:${context}`} record={signed.record} />}
      <PortableReceipt key={`portable:${context}`} target={{ deployment: deploymentId, chainId, ruleId }} record={signed.phase === "found" ? signed.record : null} />
      <ChainRulePanel key={`chain:${context}`} deployment={deploymentId} chainId={chainId} ruleId={ruleId} createTx={signed.phase === "found" ? signed.record.createTxHash : created?.txHash ?? null} />
      <Panel labelledBy="runs-title">
        <h2 id="runs-title" className={H2}>Rule {ruleId.toString()} on {chainName}: every run</h2>
        {view.stale && <p className={NOTICE} role="status">Stale: the last refresh failed ({view.error}). Showing what was read before.</p>}
        {!view.stale && view.error !== null && <p className={`${ERROR} my-2`} role="alert">Could not read the chain: {view.error}</p>}
        <dl className={FACTS}>
          <dt>Creation (from chain events)</dt>
          <dd>{created === null ? <Dash /> : <TxLink chainId={created.chainId} hash={created.txHash} />}</dd>
          <dt>Rule</dt>
          <dd>{status?.lifecycle ?? <Dash />}</dd>
          <dt>Runs seen</dt>
          <dd>{status === null ? <Dash /> : `${status.counts.executed} executed, ${status.counts.refused} refused, ${status.counts.alerts} alerts, ${status.counts.failures} failed callbacks`}</dd>
        </dl>
        <p className={`${MUTED_SMALL} mt-3`}>Counts cover only the blocks read so far; the rule page can read older blocks.</p>
      </Panel>
      <Timeline title={`On ${chainName}`} rows={status?.executorTimeline ?? null} />
      <Timeline title={`On ${chainInfo(LASNA_CHAIN_ID)?.name ?? "Reactive Lasna"} (the engine)`} rows={status?.engineTimeline ?? null} />
    </>
  );
}
