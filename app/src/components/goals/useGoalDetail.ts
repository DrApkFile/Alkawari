"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GOALS_CHANGED } from "../../lib/goals/actions.ts";
import { readGoalPlan, type GoalPlanRead } from "../../lib/goals/data.ts";
import { readGoalActivity, mergeGoalActivity, type GoalActivityPage } from "../../lib/goals/activity.ts";
import type { GoalsDeployment } from "../../lib/goals/deployments.ts";

export function useGoalDetail(target: GoalsDeployment | null, id: bigint) {
  const [data, setData] = useState<GoalPlanRead | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [events, setEvents] = useState<GoalActivityPage | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const historyCursor = useRef<Pick<GoalActivityPage, "actionNext" | "engineNext"> | null>(null);
  const epoch = useRef(0);
  const reading = useRef<number | null>(null);
  const refresh = useCallback(async () => {
    if (target === null) return;
    const version = epoch.current;
    if (reading.current === version) return;
    reading.current = version;
    try { const result = await readGoalPlan(target, id); if (epoch.current === version) { setData(result); setError(null); } }
    catch { if (epoch.current === version) setError("The latest chain read failed. Earlier values are stale; signing is unavailable. Retry to check again."); }
    try {
      const result = await readGoalActivity(target, id);
      if (epoch.current === version) {
        historyCursor.current ??= { actionNext: result.actionNext, engineNext: result.engineNext };
        setEvents((old) => ({ ...result, ...historyCursor.current, rows: mergeGoalActivity(old?.rows ?? [], result.rows) }));
        setHistoryError(null);
      }
    } catch { if (epoch.current === version) setHistoryError("Event history could not be refreshed. Earlier events may be stale; registration status is unknown."); }
    if (reading.current === version) reading.current = null;
  }, [target, id]);
  useEffect(() => {
    epoch.current += 1;
    historyCursor.current = null;
    setLoading(false);
    setData(null); setError(null); setEvents(null); setHistoryError(null);
    void refresh();
    const timer = setInterval(() => { void refresh(); }, 15_000);
    const listener = () => { void refresh(); };
    window.addEventListener(GOALS_CHANGED, listener);
    return () => { epoch.current += 1; clearInterval(timer); window.removeEventListener(GOALS_CHANGED, listener); };
  }, [refresh]);
  const older = async () => {
    if (target === null || events === null || loading) return;
    const version = epoch.current;
    setLoading(true);
    try {
      const result = await readGoalActivity(target, id, events);
      if (epoch.current === version) {
        historyCursor.current = { actionNext: result.actionNext, engineNext: result.engineNext };
        setEvents((old) => ({ ...result, rows: mergeGoalActivity(old?.rows ?? [], result.rows) })); setHistoryError(null);
      }
    } catch { if (epoch.current === version) setHistoryError("Older history was not read. The current cursor is retained for retry."); }
    finally { if (epoch.current === version) setLoading(false); }
  };
  return { data, error, events, historyError, loading, refresh, older };
}
