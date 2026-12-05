"use client";

import { useEffect, useRef, useState } from "react";
import { compareGoals } from "@alkawari/core/goals";
import { browserStore } from "../../lib/addressBook.ts";
import { findGoalReview, parseGoalReview, MAX_GOAL_REVIEW_BYTES } from "../../lib/goals/reviews.ts";
import type { GoalsDeployment } from "../../lib/goals/deployments.ts";
import type { GoalPlanRead } from "../../lib/goals/data.ts";
import type { GoalReview } from "../../lib/goals/api.ts";
import { Panel } from "../ui/Panel.tsx";
import { PillButton } from "../ui/PillButton.tsx";
import { H2, MUTED_SMALL, NOTICE } from "../ui/styles.ts";

export function GoalReadback({ data, target }: { readonly data: GoalPlanRead; readonly target: GoalsDeployment }) {
  const [review, setReview] = useState<GoalReview | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { setReview(findGoalReview(browserStore(), data.plan.terms.summaryHash)); }, [data.plan.terms.summaryHash]);
  const correctTarget = review !== null && review.checked.plan.chainId === target.chainId && review.checked.plan.deployment?.executor.toLowerCase() === target.executor.toLowerCase();
  const differences = review === null ? null : correctTarget ? compareGoals(review.checked, data.plan, data.items) : ["Signing network or executor"];
  const originalVersion = data.plan.terms.expectedPolicyVersion === 0n ? 1n : data.plan.terms.expectedPolicyVersion;
  async function load(file: File) {
    setReview(null);
    if (file.size > MAX_GOAL_REVIEW_BYTES) { setMessage("This file is too large to be a goals review."); return; }
    try {
      const checked = parseGoalReview(await file.text());
      if (checked === null) { setMessage("The file failed strict parsing or independent verification. Nothing changed on chain."); return; }
      setReview(checked); setMessage("Imported as an untrusted review copy, not authenticated signing history. Compared with the chain below.");
    } catch { setMessage("The file could not be read. Nothing changed on chain."); }
  }
  return <Panel labelledBy="goal-readback-title"><h2 id="goal-readback-title" className={H2}>Read back from the chain</h2>
    <p className={`${MUTED_SMALL} wrap-anywhere`}>Stored summary commitment: {data.plan.terms.summaryHash}</p>
    {differences === null ? <p className={NOTICE}>The original checked review is not available in this browser. Chain terms are shown above; a matching review has not been established.</p> : differences.length === 0 ? <><p>✓ Matches the checked review: owner, trigger, caps, expiry, ordered recipients, targets, intervals and summary commitment.</p><pre className="whitespace-pre-wrap wrap-anywhere text-sm mt-3">{review?.checked.summary}</pre></> : <p className={NOTICE}>Review mismatch: {differences.join(", ")}. Do not rely on this local draft.</p>}
    <p className={`${MUTED_SMALL} mt-3`}>The commitment records creation terms. Later owner-authorized shared policy changes appear separately and preserve spending history. A copied draft alone does not identify its author.</p>
    {data.policy !== null && data.policy.version !== originalVersion && <p className={NOTICE}>The shared policy has changed since creation. Its current budget, protected balance and pause state shown above govern payments; the creation summary remains historical.</p>}
    <input ref={input} type="file" accept="application/json,.json" aria-label="Goals review file" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file !== undefined) void load(file); event.target.value = ""; }} />
    <PillButton variant="secondary" onClick={() => { input.current?.click(); }}>Check goals review file</PillButton>
    {message !== null && <p className={NOTICE} role="status">{message}</p>}
  </Panel>;
}
