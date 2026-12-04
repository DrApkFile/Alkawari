"use client";

import { useCallback, useEffect, useState } from "react";
import { TESTNET_LIMITS } from "@alkawari/core";
import { preflightClient, watchClient } from "../lib/clients.ts";
import { chainInfo } from "../lib/chains.ts";
import { formatChainTime } from "../lib/time.ts";
import { preflightPasses, runPreflight, type PreflightReport, type StepResult } from "../lib/preflight.ts";
import type { VerifiedResponse } from "../lib/planApi.ts";
import { runWatchPreflight, watchPasses, type WatchReport } from "../lib/watchPreflight.ts";
import { Dash } from "./TxLink.tsx";
import { Panel } from "./ui/Panel.tsx";
import { PillButton } from "./ui/PillButton.tsx";
import { BAD, CODE, H2, LABEL, LEDGER, MUTED, MUTED_SMALL, OK, STALE } from "./ui/styles.ts";

interface Props {
  readonly plan: VerifiedResponse;
  readonly onReport: (passes: boolean) => void;
}

function StepLine({ title, result }: { readonly title: string; readonly result: StepResult | null }) {
  if (result === null) return <li><span className={LABEL}>{title}</span> not needed (this rule moves no funds)</li>;
  if (result.kind === "passes") return <li><span className={LABEL}>{title}</span> <span className={OK}>would succeed</span></li>;
  if (result.kind === "unchecked") return <li><span className={LABEL}>{title}</span> <span className={STALE}>not checked</span> {result.message}</li>;
  return (
    <li>
      <span className={LABEL}>{title}</span> <span className={BAD}>would revert: <code className={CODE}>{result.name}</code></span> {result.message}
    </li>
  );
}

export function Preflight({ plan, onReport }: Props) {
  const [report, setReport] = useState<PreflightReport | null>(null);
  const [watch, setWatch] = useState<WatchReport | null>(null);
  const [running, setRunning] = useState(false);
  const chainName = chainInfo(plan.actionChainId)?.name ?? `chain ${plan.actionChainId}`;

  const run = useCallback(async () => {
    setRunning(true);
    onReport(false);
    const target = { chainName, executor: plan.executor, owner: plan.owner, createRuleData: plan.createRule.data };
    const [result, watched] = await Promise.all([
      runPreflight(preflightClient(plan.actionChainId), plan.owner, plan.approve, plan.createRule),
      runWatchPreflight(watchClient(plan.actionChainId), target),
    ]);
    setReport(result);
    setWatch(watched);
    setRunning(false);
    onReport(preflightPasses(result) && watchPasses(watched));
  }, [plan, onReport, chainName]);

  useEffect(() => {
    void run();
  }, [run]);

  return (
    <Panel labelledBy="preflight-title">
      <h2 id="preflight-title" className={H2}>Pre-flight on {chainName}</h2>
      <p className={MUTED}>
        Before any signature, Alkawari simulates both transactions from your wallet against the latest block. The plan was checked with the
        chain&rsquo;s own time, {formatChainTime(BigInt(plan.now))}.
      </p>
      {report === null ? (
        <p className="my-3">{running ? "Simulating…" : <Dash />}</p>
      ) : (
        <>
          <p className={`${MUTED_SMALL} mt-3`}>
            Block {report.blockNumber === null ? <Dash /> : report.blockNumber.toString()}, time{" "}
            {report.blockTimestamp === null ? <Dash /> : formatChainTime(report.blockTimestamp)}
          </p>
          <ul className={LEDGER}>
            <StepLine title="1. Approve" result={report.approve} />
            <StepLine title="2. Create rule" result={report.createRule} />
            {watch !== null && <StepLine title={`Alert limit (${TESTNET_LIMITS.MAX_WATCH_RULES_PER_OWNER.toString()} per wallet)`} result={watch.limit} />}
            {watch?.nft != null && <StepLine title="NFT contract (ERC-165)" result={watch.nft} />}
          </ul>
        </>
      )}
      <PillButton variant="secondary" disabled={running} onClick={() => { void run(); }}>
        Check again
      </PillButton>
    </Panel>
  );
}
