import { FIRST_BACKOFF_MS, MAX_RATE_LIMIT_RETRIES, MAX_RETRY_AFTER_SECONDS, MS_PER_SECOND } from "./constants.ts";

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface TransportDeps {
  readonly fetch: FetchLike;
  readonly sleep: (ms: number) => Promise<void>;
  readonly elapsedMs: () => number;
  readonly timeoutMs: number;
}

export type AttemptResult = "ok" | "rate_limited" | "timeout" | "http_error" | "network_error";

export interface AttemptRecord {
  readonly attempt: number;
  readonly result: AttemptResult;
  readonly httpStatus: number | null;
  readonly latencyMs: number;
  readonly retryAfterSeconds: number | null;
  readonly waitedBeforeNextMs: number | null;
}

export interface TransportOutcome {
  readonly attempts: readonly AttemptRecord[];
  readonly final: AttemptResult;
  readonly httpStatus: number | null;
  readonly bodyText: string | null;
  readonly retryAfterSeconds: number | null;
}

interface SingleAttempt {
  readonly result: AttemptResult;
  readonly httpStatus: number | null;
  readonly bodyText: string | null;
  readonly retryAfterSeconds: number | null;
}

function retryAfter(headers: Headers): number | null {
  const value = headers.get("retry-after");
  if (value === null) return null;
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
}

async function attemptOnce(url: string, init: RequestInit, deps: TransportDeps): Promise<SingleAttempt> {
  try {
    const response = await deps.fetch(url, { ...init, signal: AbortSignal.timeout(deps.timeoutMs) });
    const bodyText = await response.text();
    const httpStatus = response.status;
    if (response.ok) return { result: "ok", httpStatus, bodyText, retryAfterSeconds: null };
    if (httpStatus === 429) return { result: "rate_limited", httpStatus, bodyText, retryAfterSeconds: retryAfter(response.headers) };
    return { result: "http_error", httpStatus, bodyText, retryAfterSeconds: null };
  } catch (error: unknown) {
    return { result: isTimeout(error) ? "timeout" : "network_error", httpStatus: null, bodyText: null, retryAfterSeconds: null };
  }
}

function backoffMs(retryIndex: number, retryAfterSeconds: number | null): number | null {
  if (retryAfterSeconds === null) return FIRST_BACKOFF_MS * 2 ** retryIndex;
  if (retryAfterSeconds > MAX_RETRY_AFTER_SECONDS) return null;
  return Math.ceil(retryAfterSeconds * MS_PER_SECOND);
}

export async function postWithRetry(url: string, init: RequestInit, deps: TransportDeps): Promise<TransportOutcome> {
  const attempts: AttemptRecord[] = [];
  for (let index = 0; ; index += 1) {
    const started = deps.elapsedMs();
    const single = await attemptOnce(url, init, deps);
    const latencyMs = Math.round(deps.elapsedMs() - started);
    const wait = single.result === "rate_limited" && index < MAX_RATE_LIMIT_RETRIES
      ? backoffMs(index, single.retryAfterSeconds)
      : null;
    attempts.push({
      attempt: index + 1,
      result: single.result,
      httpStatus: single.httpStatus,
      latencyMs,
      retryAfterSeconds: single.retryAfterSeconds,
      waitedBeforeNextMs: wait,
    });
    if (wait === null) {
      return { attempts, final: single.result, httpStatus: single.httpStatus, bodyText: single.bodyText, retryAfterSeconds: single.retryAfterSeconds };
    }
    await deps.sleep(wait);
  }
}
