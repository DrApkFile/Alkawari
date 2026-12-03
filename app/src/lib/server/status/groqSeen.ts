import { processShared } from "../processShared.ts";
import type { FetchLike } from "./fetchLike.ts";

export interface GroqSeen {
  readonly atMs: number;
  readonly httpStatus: number;
  readonly remainingRequests: number | null;
  readonly limitRequests: number | null;
  readonly remainingTokens: number | null;
  readonly limitTokens: number | null;
  readonly resetRequests: string | null;
}

const store = processShared<{ last: GroqSeen | null }>("groqSeen", () => ({ last: null }));

function numberHeader(headers: Headers, name: string): number | null {
  const value = headers.get(name);
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function seenFrom(response: Pick<Response, "status" | "headers">, atMs: number): GroqSeen {
  const headers = response.headers;
  return {
    atMs,
    httpStatus: response.status,
    remainingRequests: numberHeader(headers, "x-ratelimit-remaining-requests"),
    limitRequests: numberHeader(headers, "x-ratelimit-limit-requests"),
    remainingTokens: numberHeader(headers, "x-ratelimit-remaining-tokens"),
    limitTokens: numberHeader(headers, "x-ratelimit-limit-tokens"),
    resetRequests: headers.get("x-ratelimit-reset-requests"),
  };
}

export function observeGroq(inner: FetchLike, clock: () => number): FetchLike {
  return async (url, init) => {
    const response = await inner(url, init);
    store.last = seenFrom(response, clock());
    return response;
  };
}

export function lastGroqSeen(): GroqSeen | null {
  return store.last;
}
