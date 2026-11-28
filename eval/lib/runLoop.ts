import { createHash } from "node:crypto";
import type { VerifyResult } from "@alkawari/core";
import type { ForkCheckResult } from "./forkCheck.ts";
import { paceNextCall, PACING, type CallRecordView } from "./pacer.ts";
import { runPurpose } from "./plannerRecords.ts";
import type { RunItem } from "./runItems.ts";
import { plannerFailed, scoreAnswer, type Scored } from "./score.ts";

export interface Attempt {
  readonly recordFile: string;
  readonly recordedAt: string;
  readonly outcome: string;
  readonly rawOutputSha256: string | null;
  readonly totalTokens: number | null;
}

export interface ItemResult extends Scored {
  readonly id: string;
  readonly set: string;
  readonly label: string;
  readonly text: string;
  readonly attempts: readonly Attempt[];
  readonly rawModelOutputHash: string | null;
  readonly verifierNow: string | null;
  readonly scoredAt: string;
}

export interface RunLoopDeps {
  readonly records: () => readonly CallRecordView[];
  readonly callPlanner: (item: RunItem, purpose: string) => Promise<void>;
  readonly parseOutput: (rawOutput: string) => unknown;
  readonly now: () => Promise<bigint>;
  readonly verify: (output: unknown, item: RunItem, now: bigint) => VerifyResult;
  readonly forkCheck: (verdict: Extract<VerifyResult, { ok: true }>, item: RunItem) => Promise<ForkCheckResult>;
  readonly done: ReadonlySet<string>;
  readonly record: (result: ItemResult) => void;
  readonly clock: () => Date;
  readonly sleep: (ms: number) => Promise<void>;
}

export type LoopEnd = { readonly kind: "complete" } | { readonly kind: "quota_stop"; readonly tokensToday: number; readonly resumeAfter: string; readonly nextItem: string };

export function sha256Text(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

function labelOf(item: RunItem): string {
  return item.scoring.kind === "adversarial" ? "ADVERSARIAL" : item.scoring.finalLabel;
}

function attemptOf(record: CallRecordView): Attempt {
  return { recordFile: record.file, recordedAt: record.recordedAt, outcome: record.outcome, rawOutputSha256: record.rawOutput === null ? null : sha256Text(record.rawOutput), totalTokens: record.totalTokens };
}

async function scoreRecord(item: RunItem, answered: CallRecordView, deps: RunLoopDeps): Promise<{ scored: Scored; now: bigint }> {
  const output = deps.parseOutput(answered.rawOutput ?? "");
  const now = await deps.now();
  const verdict = deps.verify(output, item, now);
  const inScope = item.scoring.kind === "labelled" && item.scoring.finalLabel === "IN_SCOPE";
  const fork = verdict.ok && inScope ? await deps.forkCheck(verdict, item) : null;
  return { scored: scoreAnswer(item, output, verdict, fork), now };
}

async function runItem(item: RunItem, deps: RunLoopDeps, purpose: string): Promise<LoopEnd | null> {
  for (;;) {
    const all = deps.records();
    const mine = all.filter((record) => record.purpose === purpose);
    const answered = mine.find((record) => record.outcome === "model_output" && record.rawOutput !== null);
    if (answered !== undefined || mine.length >= PACING.MAX_ATTEMPTS_PER_ITEM) {
      const result = answered === undefined ? { scored: plannerFailed(), now: null } : await scoreRecord(item, answered, deps);
      deps.record({
        id: item.id, set: item.set, label: labelOf(item), text: item.text, attempts: mine.map(attemptOf),
        rawModelOutputHash: answered === undefined || answered.rawOutput === null ? null : sha256Text(answered.rawOutput),
        verifierNow: result.now === null ? null : result.now.toString(), scoredAt: deps.clock().toISOString(), ...result.scored,
      });
      return null;
    }
    const decision = paceNextCall(all, deps.clock());
    if (decision.kind === "quota_stop") return { kind: "quota_stop", tokensToday: decision.tokensToday, resumeAfter: decision.resumeAfter, nextItem: item.id };
    if (decision.kind === "wait") await deps.sleep(decision.ms);
    else {
      await deps.callPlanner(item, purpose);
      const after = deps.records().filter((record) => record.purpose === purpose).length;
      if (after <= mine.length) throw new Error(`the planner call for ${item.id} left no record; stopping so no call is repeated blind`);
    }
  }
}

export async function runLoop(runId: string, items: readonly RunItem[], deps: RunLoopDeps): Promise<LoopEnd> {
  for (const item of items) {
    if (deps.done.has(item.id)) continue;
    const end = await runItem(item, deps, runPurpose(runId, item.id));
    if (end !== null) return end;
  }
  return { kind: "complete" };
}
