"use client";

import { useEffect, useRef, useState } from "react";
import { checkGoalResponse, goalsRequestSchema, goalsResponseSchema, type GoalReview, type GoalsRequest } from "../../lib/goals/api.ts";
import { browserStore } from "../../lib/addressBook.ts";
import { saveGoalReview } from "../../lib/goals/reviews.ts";

export function useGoalsPlanner(owner: string) {
  const [review, setReview] = useState<GoalReview | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(true);
  const version = useRef(0);
  const active = useRef(false);
  useEffect(() => {
    version.current += 1;
    setReview(null);
    setMessage(null);
    setCode(null);
    active.current = false;
    setBusy(false);
    return () => { version.current += 1; };
  }, [owner]);

  async function plan(request: GoalsRequest) {
    if (active.current) return;
    const generation = ++version.current;
    active.current = true;
    setBusy(true);
    setReview(null);
    setMessage(null);
    setCode(null);
    try {
      const response = await fetch("/api/goals/plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(goalsRequestSchema.parse(request)) });
      const raw: unknown = await response.json();
      if (generation !== version.current) return;
      const parsed = goalsResponseSchema.safeParse(raw);
      if (!parsed.success) { setMessage("The server's answer was not a supported goals response. Nothing was created or transferred."); return; }
      if (parsed.data.status !== "checked") { setCode(parsed.data.code); setMessage(parsed.data.message); return; }
      const checked = checkGoalResponse(request, parsed.data);
      if (checked === null) { setMessage("The draft did not agree with the local verifier, summary fingerprint or configured deployment. Signing is unavailable."); return; }
      setSaved(saveGoalReview(browserStore(), checked));
      setReview(checked);
    } catch {
      if (generation === version.current) setMessage("The request or network could not be read. Nothing was created or transferred; retry planning.");
    } finally {
      if (generation === version.current) { active.current = false; setBusy(false); }
    }
  }
  return { review: review?.checked.plan.owner.toLowerCase() === owner.toLowerCase() ? review : null, message, code, busy, saved, plan };
}
