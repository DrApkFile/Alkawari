"use client";

import { useMemo } from "react";
import { goalsDeployment } from "../../lib/goals/deployments.ts";
import { goalWalletScope } from "../../lib/goals/actions.ts";
import { LASNA_CHAIN_ID, txUrl } from "../../lib/chains.ts";
import { useWallet } from "../useWallet.ts";
import { Panel } from "../ui/Panel.tsx";
import { PillButton } from "../ui/PillButton.tsx";
import { H2, MUTED_SMALL, NOTICE } from "../ui/styles.ts";
import { GoalProgress } from "./GoalProgress.tsx";
import { GoalReadback } from "./GoalReadback.tsx";
import { GoalPolicyControls } from "./GoalPolicyControls.tsx";
import { GoalPlanControls } from "./GoalPlanControls.tsx";
import { GoalFunding } from "./GoalFunding.tsx";
import { GoalPending } from "./GoalPending.tsx";
import { useGoalDetail } from "./useGoalDetail.ts";

export function GoalDetail({ chainId, id }: { readonly chainId: number; readonly id: bigint }) {
  const target = useMemo(() => goalsDeployment(chainId), [chainId]);
  const state = useGoalDetail(target, id);
  const wallet = useWallet();
  const data = state.data;
  const owner = data !== null && wallet.account?.toLowerCase() === data.plan.owner.toLowerCase();
  const registration = state.historyError === null ? state.events?.rows.find((row) => row.chainId === LASNA_CHAIN_ID && row.registration !== null)?.registration : undefined;
  const changed = () => { void state.refresh(); };
  const scope = data === null || target === null ? null : goalWalletScope(target.chainId, target.executor, data.plan.owner);
  const inline = scope === null ? [] : [`${scope}:policy`, `${scope}:approve`, `${scope}:plan:${id.toString()}:pause`, `${scope}:plan:${id.toString()}:resume`, `${scope}:plan:${id.toString()}:cancel`];
  return <main className="w-full max-w-4xl mx-auto px-4 sm:px-6 pb-10 text-[rgba(30,50,90,0.9)]"><a className="text-sm underline" href="/goals">All goals and bills</a><h1 className="font-display text-4xl mt-4 mb-3 wrap-anywhere">Goals plan {id.toString()}</h1>
    {target === null ? <p className={NOTICE}>No goals executor is recorded for this chain. This page cannot claim a live plan or offer signing.</p> : <>
      <p className={`${MUTED_SMALL} wrap-anywhere`}>{target.name} · executor {target.executor}</p>
      {state.error !== null && <p className={NOTICE} role="status">{state.error}</p>}
      <PillButton variant="secondary" onClick={changed}>Refresh chain reads</PillButton>
      {data === null ? <p className={`${MUTED_SMALL} mt-4`}>{state.error === null ? "Reading the actual plan…" : "No readable plan is available."}</p> : <><GoalProgress data={data} /><GoalReadback data={data} target={target} />
        {owner && state.error === null && <><GoalPlanControls target={target} id={id} data={data} changed={changed} /><GoalPolicyControls target={target} data={data} changed={changed} /><GoalFunding target={target} data={data} changed={changed} /></>}
        {!owner && <p className={NOTICE}>Connect the creating wallet to manage this plan.</p>}
      </>}
      <Panel labelledBy="goal-events-title"><h2 id="goal-events-title" className={H2}>Chain activity</h2><p className={MUTED_SMALL}>Engine registration: {registration === "registered" ? "Registered in the observed engine history" : registration === "rejected" ? "Not registered" : registration === "closed" ? "Subscription closed" : "Unknown — no current registration evidence read"}. Registration alone does not establish fee readiness or a completed payment.</p>
        {state.historyError !== null && <p className={NOTICE}>{state.historyError}</p>}
        <ul className="space-y-2 mt-3">{state.events?.rows.map((row) => <li key={row.key}><a className="underline text-sm wrap-anywhere" href={txUrl(row.chainId, row.hash) ?? undefined} target="_blank" rel="noreferrer">{row.label} · block {row.block.toString()} · {row.chainId === LASNA_CHAIN_ID ? "Reactive" : target.name}</a></li>)}</ul>
        {state.events?.rows.length === 0 && <p className={MUTED_SMALL}>No matching events in the pages read. Older history may contain more.</p>}
        {state.events !== null && (state.events.actionNext !== null || state.events.engineNext !== null) && <PillButton variant="secondary" disabled={state.loading} onClick={() => { void state.older(); }}>{state.loading ? "Reading older events…" : "Read older events"}</PillButton>}
      </Panel><GoalPending exclude={owner && state.error === null ? inline : []} />
    </>}
  </main>;
}
