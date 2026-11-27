import type { PlannerCallRecord, PlannerDeps } from "../src/index.ts";
import type { FetchLike } from "../src/transport.ts";

export const FAKE_KEY = "gsk_TESTONLY0000000000000000000000000000000000000000000000";
export const CONFIG = { apiKey: FAKE_KEY };

export interface Scripted {
  readonly status: number;
  readonly body: string;
  readonly headers?: Readonly<Record<string, string>>;
}

export type Step = Scripted | "hang" | "network_error";

export interface FakeHarness {
  readonly deps: PlannerDeps;
  readonly records: PlannerCallRecord[];
  readonly sleeps: number[];
  readonly requests: { readonly url: string; readonly init: RequestInit }[];
}

function hang(signal: AbortSignal | null | undefined): Promise<Response> {
  return new Promise((_resolve, reject) => {
    signal?.addEventListener("abort", () => {
      reject(signal.reason instanceof Error ? signal.reason : new Error("aborted"));
    });
  });
}

export function harness(steps: readonly Step[], timeoutMs = 1_000): FakeHarness {
  const queue = [...steps];
  const records: PlannerCallRecord[] = [];
  const sleeps: number[] = [];
  const requests: { url: string; init: RequestInit }[] = [];
  let clock = 0;
  const fetch: FetchLike = (url, init) => {
    requests.push({ url, init });
    clock += 100;
    const step = queue.shift();
    if (step === undefined) throw new Error("fake fetch: no scripted response left");
    if (step === "hang") return hang(init.signal);
    if (step === "network_error") return Promise.reject(new TypeError("fetch failed"));
    return Promise.resolve(new Response(step.body, { status: step.status, headers: step.headers ?? {} }));
  };
  const deps: PlannerDeps = {
    fetch,
    sleep: (ms) => {
      sleeps.push(ms);
      clock += ms;
      return Promise.resolve();
    },
    elapsedMs: () => clock,
    wallClock: () => new Date("2026-11-27T12:00:00.000Z"),
    recorder: (record) => {
      records.push(record);
      return null;
    },
    timeoutMs,
  };
  return { deps, records, sleeps, requests };
}

export function completion(content: string | null, finishReason = "stop"): Scripted {
  return {
    status: 200,
    body: JSON.stringify({
      id: "chatcmpl-test",
      model: "openai/gpt-oss-120b",
      choices: [{ index: 0, finish_reason: finishReason, message: { role: "assistant", content } }],
      usage: { prompt_tokens: 1400, completion_tokens: 200, total_tokens: 1600 },
    }),
  };
}

export function answer(value: unknown): Scripted {
  return completion(JSON.stringify({ answer: value }));
}

export function rateLimited(retryAfterSeconds?: string): Scripted {
  return {
    status: 429,
    body: JSON.stringify({ error: { message: "Rate limit reached for model", type: "tokens", code: "rate_limit_exceeded" } }),
    headers: retryAfterSeconds === undefined ? {} : { "retry-after": retryAfterSeconds },
  };
}
