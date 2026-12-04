import { existsSync } from "node:fs";
import { relative } from "node:path";
import { TESTNET_REGISTRY, verifyPlan } from "@alkawari/core";
import * as planner from "@alkawari/planner";
import { BENCH_ADDRESS_BOOK, BENCH_CONTEXT } from "./lib/benchContext.ts";
import { forkCheck } from "./lib/forkCheck.ts";
import { startForkPool, type ForkPool } from "./lib/forkPool.ts";
import { loadFrozenSet } from "./lib/frozenSets.ts";
import { openJournal } from "./lib/journal.ts";
import { BENCHMARK_DIR, PLANNER_CALLS_DIR, REPO_ROOT } from "./lib/paths.ts";
import { loadPlannerConfig } from "./lib/plannerEnv.ts";
import { readCallRecords } from "./lib/plannerRecords.ts";
import { gitState, writeRunFile } from "./lib/runFile.ts";
import { runItems } from "./lib/runItems.ts";
import { runLoop } from "./lib/runLoop.ts";
import { summarizeRun } from "./lib/runSummary.ts";

const QUOTA_STOP_EXIT = 3;
const MS_PER_SECOND = 1_000;
const RUN_ID = /^\d{3}-[a-z0-9-]+$/;

const [setName, runId] = process.argv.slice(2);
if (setName === undefined || runId === undefined || !RUN_ID.test(runId)) throw new Error("usage: tsx eval/run.ts <set> <run id, e.g. 001-b5>");
if (existsSync(`${BENCHMARK_DIR}/run-${runId}.json`)) throw new Error(`run ${runId} is already complete; use a new run id`);
const set = loadFrozenSet(REPO_ROOT, setName);
const items = runItems(set);
const book = [...BENCH_ADDRESS_BOOK];
const git = gitState();
const config = loadPlannerConfig();
const journalPath = `${BENCHMARK_DIR}/run-${runId}.journal.jsonl`;
const resumed = existsSync(journalPath);
const journal = openJournal(journalPath, {
  type: "header", runId, set: set.name, benchmarkVersion: set.benchmarkVersion, freezeId: set.freezeId, setSha256: set.sha256, labelsSha256: set.labelsSha256,
  gitCommit: git.commit, gitDirty: git.dirty, startedAt: new Date().toISOString(), model: planner.PLANNER_MODEL, provider: planner.PLANNER_PROVIDER, temperature: planner.PLANNER_TEMPERATURE,
});
const session = resumed ? { type: "session" as const, at: new Date().toISOString(), gitCommit: git.commit, gitDirty: git.dirty } : null;
if (session !== null) journal.append(session);
const results = [...journal.results];
const started: { pool: ForkPool | null } = { pool: null };
const forks = async (): Promise<ForkPool> => {
  started.pool ??= await startForkPool();
  return started.pool;
};
const needsForks = items.some((item) => item.scoring.kind === "labelled" && item.scoring.finalLabel === "IN_SCOPE");

let end;
try {
  end = await runLoop(runId, items, {
    records: () => readCallRecords(PLANNER_CALLS_DIR, REPO_ROOT),
    callPlanner: async (item, purpose) => {
      await planner.runPlanner({ input: { sentence: item.text, addressBook: book }, config, purpose }, planner.nodePlannerDeps(PLANNER_CALLS_DIR, config.apiKey));
    },
    parseOutput: (raw) => planner.modelOutput(raw).output,
    now: async () => (needsForks ? (await forks()).now() : BigInt(Math.floor(Date.now() / MS_PER_SECOND))),
    verify: (output, item, now) => verifyPlan(output, { userText: item.text, connectedAddress: BENCH_CONTEXT.connectedAddress, addressBook: book, environment: "testnet", now, registry: TESTNET_REGISTRY }),
    forkCheck: async (verdict, item) => {
      if (item.scoring.kind !== "labelled" || item.scoring.oracle === null) throw new Error(`${item.id} is IN_SCOPE with no oracle spec`);
      return forkCheck(await forks(), verdict.plan, verdict.summary, item.scoring.oracle, book);
    },
    done: journal.doneIds,
    record: (result) => {
      journal.append({ type: "item", result: { ...result } });
      results.push({ ...result });
      process.stdout.write(`${result.id} ${result.outcome}\n`);
    },
    clock: () => new Date(),
    sleep: async (ms) => {
      await new Promise((resolve) => setTimeout(resolve, ms));
    },
  });
} finally {
  started.pool?.stop();
}

if (end.kind === "quota_stop") {
  journal.append({ type: "quota_stop", at: new Date().toISOString(), tokensToday: end.tokensToday, resumeAfter: end.resumeAfter, nextItem: end.nextItem });
  process.stdout.write(`Stopped before ${end.nextItem}: ${end.tokensToday} tokens recorded today. Resume after ${end.resumeAfter} with: npx tsx eval/run.ts ${set.name} ${runId}\n`);
  process.exitCode = QUOTA_STOP_EXIT;
} else {
  const sessions = [...journal.lines.filter((entry) => entry.type === "session" || entry.type === "quota_stop"), ...(session === null ? [] : [session])];
  const path = writeRunFile(runId, {
    runId, kind: "benchmark", benchmarkVersion: set.benchmarkVersion, freezeId: set.freezeId,
    gitCommit: journal.header.gitCommit, gitDirty: journal.header.gitDirty, startedAt: journal.header.startedAt, finishedAt: new Date().toISOString(),
    model: planner.PLANNER_MODEL, provider: planner.PLANNER_PROVIDER, temperature: planner.PLANNER_TEMPERATURE,
    setHashes: { [set.name]: set.sha256 }, labelsHash: set.labelsSha256, context: BENCH_CONTEXT,
    journal: relative(REPO_ROOT, journalPath), sessions, forks: needsForks ? "anvil forks of Base Sepolia and Unichain Sepolia; see each item's oracleResult.chain" : "none: no IN_SCOPE item",
    summary: summarizeRun(results), items: results,
  });
  process.stdout.write(`${relative(REPO_ROOT, path)}: ${JSON.stringify(summarizeRun(results).outcomes)}\n`);
}
