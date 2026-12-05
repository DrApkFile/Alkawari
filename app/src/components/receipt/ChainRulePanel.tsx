"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import type { Hex } from "viem";
import { TESTNET_REGISTRY } from "@alkawari/core";
import { deploymentFor } from "../../lib/chains.ts";
import { liveReadBackIo } from "../../lib/readback.ts";
import { NOT_READABLE_YET, READ_RETRIES, readChainRuleOnce, sleepMs, withRetries, type ChainRuleRead } from "../../lib/receiptRead.ts";
import { Raw } from "../common/Raw.tsx";
import { Dash } from "../TxLink.tsx";
import { Panel } from "../ui/Panel.tsx";
import { PillButton } from "../ui/PillButton.tsx";
import { CODE, FACTS, H2, MUTED_SMALL, NOTICE, STALE } from "../ui/styles.ts";

interface Props {
  readonly deployment: number;
  readonly chainId: number;
  readonly ruleId: bigint;
  readonly createTx: Hex | null;
}

type View = { readonly phase: "waiting" } | { readonly phase: "reading"; readonly retry: number } | { readonly phase: "done"; readonly read: ChainRuleRead };

export function ChainRulePanel({ deployment, chainId, ruleId, createTx }: Props) {
  const [view, setView] = useState<View>({ phase: "waiting" });
  const live = useRef(true);
  const needsCreation = deploymentFor(deployment, chainId)?.abi !== "v3";

  const run = useCallback(async () => {
    if (createTx === null && needsCreation) return;
    setView({ phase: "reading", retry: 0 });
    const read = await withRetries(() => readChainRuleOnce(liveReadBackIo, deployment, chainId, ruleId, createTx, TESTNET_REGISTRY), {
      sleep: sleepMs,
      onRetry: (retry) => { if (live.current) setView({ phase: "reading", retry }); },
    });
    if (live.current) setView({ phase: "done", read });
  }, [deployment, chainId, ruleId, createTx, needsCreation]);

  useEffect(() => {
    live.current = true;
    void run();
    return () => { live.current = false; };
  }, [run]);

  return (
    <Panel labelledBy="chain-rule-title" testId="chain-rule">
      <h2 id="chain-rule-title" className={H2}>The rule as the chain holds it</h2>
      <p className={`${MUTED_SMALL} mb-3`}>Read now from the executor on chain {chainId} with <code className={CODE}>getRule</code>{needsCreation ? " and the creation transaction’s RuleCreated event" : ", including the stored trigger fields"}.</p>
      {view.phase === "waiting" && <p>Looking for the creation transaction <Dash /></p>}
      {view.phase === "reading" && <p>{view.retry === 0 ? "Reading the rule…" : `Not readable yet; trying again (${view.retry} of ${READ_RETRIES})…`}</p>}
      {view.phase === "done" && view.read.kind === "not_yet" && <p className={STALE} role="status"><strong>{NOT_READABLE_YET}</strong> {view.read.message}</p>}
      {view.phase === "done" && view.read.kind === "unreadable" && <p className={NOTICE}><strong>Could not read:</strong> {view.read.message}</p>}
      {view.phase === "done" && view.read.kind === "ready" && (
        <dl className={`${FACTS} mb-3`}>
          {view.read.facts.map((fact) => (
            <Fragment key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>{fact.value}<Raw text={fact.raw} /></dd>
            </Fragment>
          ))}
        </dl>
      )}
      <PillButton variant="secondary" disabled={view.phase === "reading" || (createTx === null && needsCreation)} onClick={() => { void run(); }}>Read again</PillButton>
    </Panel>
  );
}
