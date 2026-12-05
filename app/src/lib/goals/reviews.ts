import { z } from "zod";
import type { KeyValueStore } from "../addressBook.ts";
import { checkGoalResponse, goalsCheckedSchema, goalsRequestSchema, type GoalReview } from "./api.ts";

export const GOAL_REVIEWS_KEY = "alkawari.goalReviews.v1";
const MAX_REVIEWS = 50;
const storedReview = z.strictObject({ request: goalsRequestSchema, response: goalsCheckedSchema });
const storedList = z.array(storedReview).max(MAX_REVIEWS);
export const MAX_GOAL_REVIEW_BYTES = 100_000;

export function parseGoalReview(text: string): GoalReview | null {
  if (new TextEncoder().encode(text).length > MAX_GOAL_REVIEW_BYTES) return null;
  try {
    const parsed = storedReview.safeParse(JSON.parse(text));
    return parsed.success ? checkGoalResponse(parsed.data.request, parsed.data.response) : null;
  } catch { return null; }
}

export function saveGoalReview(store: KeyValueStore | null, review: GoalReview): boolean {
  if (store === null) return false;
  try {
    const raw = store.getItem(GOAL_REVIEWS_KEY);
    const old = storedList.safeParse(raw === null ? [] : JSON.parse(raw));
    if (!old.success) return false;
    const next = [{ request: review.request, response: review.response }, ...old.data.filter((entry) => entry.response.summaryHash !== review.response.summaryHash)].slice(0, MAX_REVIEWS);
    store.setItem(GOAL_REVIEWS_KEY, JSON.stringify(next));
    return true;
  } catch { return false; }
}
export function findGoalReview(store: KeyValueStore | null, hash: string): GoalReview | null {
  if (store === null) return null;
  try {
    const raw = store.getItem(GOAL_REVIEWS_KEY);
    const records = storedList.safeParse(raw === null ? [] : JSON.parse(raw));
    if (!records.success) return null;
    const found = records.data.find((record) => record.response.summaryHash === hash);
    return found === undefined ? null : checkGoalResponse(found.request, found.response);
  } catch { return null; }
}
export function downloadGoalReview(review: GoalReview): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ request: review.request, response: review.response }, null, 2)], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `alkawari-goals-${review.checked.summaryHash}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}
