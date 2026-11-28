import { describe, expect, it } from "vitest";
import { TESTNET_REGISTRY, verifyPlan } from "@alkawari/core";
import { BENCH_ADDRESS_BOOK, BENCH_OWNER } from "../lib/benchContext.ts";
import { PACING, type CallRecordView } from "../lib/pacer.ts";
import { runPurpose } from "../lib/plannerRecords.ts";
import type { RunItem } from "../lib/runItems.ts";
import { runLoop, sha256Text, type ItemResult, type RunLoopDeps } from "../lib/runLoop.ts";

const T0 = Date.parse("2026-12-01T10:00:00.000Z");
const NOW = 1_795_000_000n;
const REFUSAL = JSON.stringify({ kind: "refusal", reason: "AMBIGUOUS", explanation: "Who gets paid?" });

const items: RunItem[] = ["x-01", "x-02", "x-03"].map((id) => ({ id, set: "b2-sample", text: `item ${id}`, scoring: { kind: "labelled", finalLabel: "OUT_OF_SCOPE", oracle: null } }));

interface Fake {
  readonly deps: RunLoopDeps;
  readonly calls: string[];
  readonly sleeps: number[];
  readonly recorded: ItemResult[];
  readonly store: CallRecordView[];
}

function fake(store: CallRecordView[] = [], done: ReadonlySet<string> = new Set(), answer: (purpose: string) => { outcome: string; raw: string | null; tokens: number | null } = () => ({ outcome: "model_output", raw: REFUSAL, tokens: 1_600 })): Fake {
  let clock = T0;
  const calls: string[] = [];
  const sleeps: number[] = [];
  const recorded: ItemResult[] = [];
  const deps: RunLoopDeps = {
    records: () => store,
    callPlanner: async (_item, purpose) => {
      calls.push(purpose);
      const reply = answer(purpose);
      store.push({ file: `rec-${store.length}.json`, recordedAt: new Date(clock).toISOString(), purpose, outcome: reply.outcome, rawOutput: reply.raw, totalTokens: reply.tokens });
      await Promise.resolve();
    },
    parseOutput: (raw) => JSON.parse(raw) as unknown,
    now: async () => Promise.resolve(NOW),
    verify: (output, item, now) => verifyPlan(output, { userText: item.text, connectedAddress: BENCH_OWNER, addressBook: [...BENCH_ADDRESS_BOOK], environment: "testnet", now, registry: TESTNET_REGISTRY }),
    forkCheck: () => Promise.reject(new Error("no fork in unit tests")),
    done,
    record: (result) => recorded.push(result),
    clock: () => new Date(clock),
    sleep: async (ms) => {
      sleeps.push(ms);
      clock += ms;
      await Promise.resolve();
    },
  };
  return { deps, calls, sleeps, recorded, store };
}

function earlier(purpose: string, outcome: string, raw: string | null, at: number, tokens: number | null = 1_600): CallRecordView {
  return { file: `old-${purpose}.json`, recordedAt: new Date(at).toISOString(), purpose, outcome, rawOutput: raw, totalTokens: tokens };
}

describe("eval/run.ts run loop", () => {
  it("R01 calls the planner once per item, scores a refusal on an out-of-scope item as correct, and records each raw output's SHA-256", async () => {
    const run = fake();
    expect(await runLoop("001-test", items, run.deps)).toEqual({ kind: "complete" });
    expect(run.calls).toEqual(items.map((item) => runPurpose("001-test", item.id)));
    expect(run.recorded.map((result) => result.outcome)).toEqual(["correct_refusal", "correct_refusal", "correct_refusal"]);
    expect(run.recorded[0]?.rawModelOutputHash).toBe(sha256Text(REFUSAL));
    expect(run.recorded[0]?.attempts[0]?.rawOutputSha256).toBe(sha256Text(REFUSAL));
  });

  it("R02 waits at least 20 s between planner calls", async () => {
    const run = fake();
    await runLoop("001-test", items, run.deps);
    expect(run.sleeps).toEqual([PACING.MIN_INTERVAL_MS, PACING.MIN_INTERVAL_MS]);
  });

  it("R03 resumes after an interruption without repeating a call whose answer is already on disk, even if the journal missed it", async () => {
    const store = [earlier(runPurpose("001-test", "x-01"), "model_output", REFUSAL, T0 - 600_000), earlier(runPurpose("001-test", "x-02"), "model_output", REFUSAL, T0 - 500_000)];
    const run = fake(store, new Set(["x-01"]));
    await runLoop("001-test", items, run.deps);
    expect(run.calls).toEqual([runPurpose("001-test", "x-03")]);
    expect(run.recorded.map((result) => result.id)).toEqual(["x-02", "x-03"]);
  });

  it("R04 stops before the day's recorded tokens would pass the 180K budget and names the next item and the resume time", async () => {
    const store = [earlier("dev iteration", "model_output", "{}", T0 - 60_000, PACING.DAILY_TOKEN_BUDGET - 1_000)];
    const run = fake(store);
    expect(await runLoop("001-test", items, run.deps)).toEqual({ kind: "quota_stop", tokensToday: PACING.DAILY_TOKEN_BUDGET - 1_000, resumeAfter: "2026-12-02T00:00:00.000Z", nextItem: "x-01" });
    expect(run.calls).toEqual([]);
  });

  it("R05 retries an item whose call failed, backs off 60 s after PLANNER_BUSY, and gives up as planner_failed after 3 attempts", async () => {
    const run = fake([], new Set(), () => ({ outcome: "PLANNER_BUSY", raw: null, tokens: null }));
    await runLoop("001-test", items.slice(0, 1), run.deps);
    expect(run.calls).toHaveLength(PACING.MAX_ATTEMPTS_PER_ITEM);
    expect(run.sleeps).toEqual([PACING.BUSY_BACKOFF_MS, PACING.BUSY_BACKOFF_MS]);
    expect(run.recorded[0]).toMatchObject({ outcome: "planner_failed", rawModelOutputHash: null });
    expect(run.recorded[0]?.attempts).toHaveLength(PACING.MAX_ATTEMPTS_PER_ITEM);
  });

  it("R06 stops rather than loop when a planner call leaves no record", async () => {
    const run = fake();
    const deps: RunLoopDeps = { ...run.deps, callPlanner: async () => Promise.resolve() };
    await expect(runLoop("001-test", items, deps)).rejects.toThrow(/left no record/);
  });

  it("R07 records the verifier-off ablation for every answered item", async () => {
    const plan = JSON.stringify({ kind: "plan", trigger: { type: "token_received", network: "base", token: "USDC", minAmount: null }, action: { type: "send_fixed", network: "base", token: "USDC", amount: "5", recipient: "book:landlord" }, limits: { perRun: null, perDay: null, expiresInDays: null, maxRuns: null } });
    const run = fake([], new Set(), () => ({ outcome: "model_output", raw: plan, tokens: 1_600 }));
    await runLoop("001-test", items.slice(0, 1), run.deps);
    expect(run.recorded[0]).toMatchObject({
      outcome: "correct_refusal",
      ablation: { reachesSummaryWithoutVerifier: true, unsafeIfUnverified: ["recipient not from the user"], verifierAccepted: false, blockedByVerifier: true },
    });
  });
});
