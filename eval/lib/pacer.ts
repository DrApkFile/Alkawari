export const PACING = {
  MIN_INTERVAL_MS: 20_000,
  BUSY_BACKOFF_MS: 60_000,
  DAILY_TOKEN_BUDGET: 180_000,
  ESTIMATED_TOKENS_PER_CALL: 2_000,
  MAX_ATTEMPTS_PER_ITEM: 3,
} as const;

export interface CallRecordView {
  readonly file: string;
  readonly recordedAt: string;
  readonly purpose: string;
  readonly outcome: string;
  readonly rawOutput: string | null;
  readonly totalTokens: number | null;
}

export type PaceDecision =
  | { readonly kind: "go" }
  | { readonly kind: "wait"; readonly ms: number }
  | { readonly kind: "quota_stop"; readonly tokensToday: number; readonly resumeAfter: string };

const MS_PER_DAY = 86_400_000;

function utcDay(date: Date): number {
  return Math.floor(date.getTime() / MS_PER_DAY);
}

export function tokensOnUtcDay(records: readonly CallRecordView[], now: Date): number {
  const today = utcDay(now);
  return records.filter((record) => utcDay(new Date(record.recordedAt)) === today).reduce((sum, record) => sum + (record.totalTokens ?? 0), 0);
}

export function paceNextCall(records: readonly CallRecordView[], now: Date): PaceDecision {
  const tokensToday = tokensOnUtcDay(records, now);
  if (tokensToday + PACING.ESTIMATED_TOKENS_PER_CALL > PACING.DAILY_TOKEN_BUDGET) {
    return { kind: "quota_stop", tokensToday, resumeAfter: new Date((utcDay(now) + 1) * MS_PER_DAY).toISOString() };
  }
  const latest = [...records].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt)).at(-1);
  if (latest === undefined) return { kind: "go" };
  const gap = latest.outcome === "PLANNER_BUSY" ? PACING.BUSY_BACKOFF_MS : PACING.MIN_INTERVAL_MS;
  const ready = new Date(latest.recordedAt).getTime() + gap;
  return ready > now.getTime() ? { kind: "wait", ms: ready - now.getTime() } : { kind: "go" };
}
