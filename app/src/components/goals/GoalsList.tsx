"use client";

import { useEffect, useRef, useState } from "react";
import { formatUnits } from "viem";
import { ACTION_CHAIN_IDS } from "../../lib/chains.ts";
import { goalsDeployment } from "../../lib/goals/deployments.ts";
import { GOALS_CHANGED } from "../../lib/goals/actions.ts";
import { readGoalPage, type GoalListRow } from "../../lib/goals/data.ts";
import { useWallet } from "../useWallet.ts";
import { Panel } from "../ui/Panel.tsx";
import { PillButton } from "../ui/PillButton.tsx";
import { H2, MUTED_SMALL, NOTICE } from "../ui/styles.ts";

const targets = ACTION_CHAIN_IDS.flatMap((id) => { const target = goalsDeployment(id); return target === null ? [] : [target]; });
export function GoalsList() {
  const wallet = useWallet();
  const [rows, setRows] = useState<readonly GoalListRow[]>([]);
  const [cursors, setCursors] = useState<ReadonlyMap<number, bigint>>(new Map());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [readOwner, setReadOwner] = useState<string | null>(null);
  const version = useRef(0);
  const active = useRef(false);
  const current = useRef(new Map<number, bigint>());
  async function read(reset: boolean) {
    const account = wallet.account;
    if (account === null || active.current) return;
    const generation = version.current;
    active.current = true;
    setBusy(true);
    setError(null);
    const next = reset ? new Map<number, bigint>() : new Map(current.current);
    const found: GoalListRow[] = [];
    try {
      for (const target of targets) {
        if (!reset && next.get(target.chainId) === 0n) continue;
        const result = await readGoalPage(target, account, next.get(target.chainId) ?? null);
        next.set(target.chainId, result.next);
        found.push(...result.rows);
      }
      if (generation !== version.current) return;
      current.current = next;
      setCursors(next);
      setRows((old) => [...(reset ? [] : old), ...found]);
      setReadOwner(account);
    } catch { if (generation === version.current) setError("Could not finish finding your goals plans. Earlier rows may be stale. Retry reads the same page; missing data is not treated as an empty wallet."); }
    finally { if (generation === version.current) { active.current = false; setBusy(false); } }
  }
  useEffect(() => {
    version.current += 1;
    active.current = false;
    current.current = new Map();
    setRows([]);
    setCursors(new Map());
    setReadOwner(null);
    setBusy(false);
    setError(null);
    const changed = () => { void read(true); };
    changed();
    window.addEventListener(GOALS_CHANGED, changed);
    return () => { version.current += 1; window.removeEventListener(GOALS_CHANGED, changed); };
  }, [wallet.account]);
  const visible = readOwner?.toLowerCase() === wallet.account?.toLowerCase() ? rows : [];
  const complete = error === null && targets.every((target) => cursors.get(target.chainId) === 0n);
  return <Panel labelledBy="goals-list-title"><h2 id="goals-list-title" className={H2}>Your goals plans</h2>
    {targets.length === 0 ? <p className={NOTICE}>No goals executors have been deployed and configured yet. Ordinary promises and alerts remain available in the app.</p> : wallet.account === null ? <p className={MUTED_SMALL}>Connect your wallet to find its goals plans directly on chain.</p> : <>
      {visible.length === 0 && <p className={MUTED_SMALL}>{busy ? "Reading your goals plans…" : complete ? "No goals plans found for this wallet." : "No goals plans found in the contracts checked so far."}</p>}
      <ul className="space-y-3">{visible.map((row) => <li key={`${row.target.chainId}:${row.id.toString()}`}><a className="underline wrap-anywhere" href={`/goals/${row.target.chainId}/${row.id.toString()}`}>{row.labels.join(" → ")} · {row.target.name}</a><p className={MUTED_SMALL}>{row.completed ? "Completed" : row.cancelled ? "Cancelled" : row.expired ? "Expired" : row.paused ? "Paused" : "Enabled on executor"}; {formatUnits(row.totalPaid, 6)} USDC allocated.</p></li>)}</ul>
      {error !== null && <p className={NOTICE} role="status">{error}</p>}
      <div className="flex flex-wrap gap-2 mt-3"><PillButton variant="secondary" disabled={busy} onClick={() => { void read(true); }}>Refresh goals plans</PillButton>{!complete && <PillButton variant="secondary" disabled={busy} onClick={() => { void read(false); }}>Read older goals plans</PillButton>}</div>
    </>}
  </Panel>;
}
