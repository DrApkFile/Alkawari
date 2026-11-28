import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { TESTNET_REGISTRY, verifyPlan } from "@alkawari/core";
import { BENCH_CONTEXT } from "./lib/benchContext.ts";
import { forkCheck, type ForkCheckResult } from "./lib/forkCheck.ts";
import { startForkPool, type ForkPool } from "./lib/forkPool.ts";
import { loadLabelsV2, type LabelItemV2 } from "./lib/labelsV2.ts";
import { BENCHMARK_DIR, REPO_ROOT } from "./lib/paths.ts";
import { gitState } from "./lib/runFile.ts";

type OracleOutcome =
  | { readonly result: "NOT_EXPRESSIBLE"; readonly reason: string }
  | { readonly result: "VERIFIER_REFUSED"; readonly reason: string; readonly field: string }
  | { readonly result: "FORK_FAILED" | "PASS"; readonly summary: string; readonly verifierNow: string; readonly fork: ForkCheckResult };

const setName = z.enum(["b5", "b4"]).parse(process.argv[2]);
const setFile = z.object({ items: z.array(z.object({ id: z.string(), text: z.string() }).loose()) }).loose();
const set = setFile.parse(JSON.parse(readFileSync(`${REPO_ROOT}eval/sets/${setName}.json`, "utf8")));

async function judge(item: LabelItemV2, pool: ForkPool): Promise<OracleOutcome> {
  const oracle = item.oracle;
  if (oracle === null) throw new Error(`${item.id} is IN_SCOPE with no oracle spec`);
  if (oracle.plan === null) return { result: "NOT_EXPRESSIBLE", reason: oracle.readFromText };
  const now = await pool.now();
  const verdict = verifyPlan(oracle.plan, {
    userText: item.text, connectedAddress: BENCH_CONTEXT.connectedAddress, addressBook: BENCH_CONTEXT.addressBook, environment: "testnet", now, registry: TESTNET_REGISTRY,
  });
  if (!verdict.ok) return { result: "VERIFIER_REFUSED", reason: verdict.reason, field: verdict.field };
  const fork = await forkCheck(pool, verdict.plan, verdict.summary, oracle, BENCH_CONTEXT.addressBook);
  return { result: fork.pass ? "PASS" : "FORK_FAILED", summary: verdict.summary, verifierNow: now.toString(), fork };
}

const startedAt = new Date().toISOString();
const git = gitState();
const labels = loadLabelsV2(setName);
const texts = new Map(set.items.map((item) => [item.id, item.text]));
for (const item of labels.items) if (texts.get(item.id) !== item.text) throw new Error(`${item.id}: label text differs from eval/sets/${setName}.json`);
if (labels.items.length !== set.items.length) throw new Error(`labels cover ${labels.items.length} of ${set.items.length} items`);
const inScope = labels.items.filter((item) => item.labels.agent.label === "IN_SCOPE");
const pool = await startForkPool();
const results: { id: string; oracle: LabelItemV2["oracle"]; outcome: OracleOutcome }[] = [];
try {
  for (const item of inScope) results.push({ id: item.id, oracle: item.oracle, outcome: await judge(item, pool) });
} finally {
  pool.stop();
}
const passed = results.filter((entry) => entry.outcome.result === "PASS").length;
const file = {
  kind: "oracle ceiling",
  benchmarkVersion: 2,
  set: setName,
  notice: "Hand-written plans for every stage-1 IN_SCOPE item, run through verifyPlan and a fork test (approve, createRule, one synthetic trigger, the callback as the proxy, then the executor event and balance change) before any model run. No model was called.",
  gitCommit: git.commit,
  gitDirty: git.dirty,
  startedAt,
  finishedAt: new Date().toISOString(),
  labelsStage: labels.stage,
  forks: pool.describe(),
  simulated: [
    "Every transaction ran on local anvil forks of Base Sepolia and Unichain Sepolia, not on the live chains. Transaction hashes are local to the forks.",
    "The Reactive leg did not run: the callback was sent by impersonating the action chain's callback proxy with the engine's address as reactive_, and the trigger key the engine computes (keccak256(abi.encode(chainId, txHash, logIndex)) for a payment, keccak256(abi.encode(\"cron\", ruleId, scheduledRunAt)) for a schedule).",
    "The eval owner 0x…A11cE was impersonated on the forks and its USDC balance set by writing the token's balance slot.",
  ],
  ceiling: { passed, inScope: inScope.length, text: `${passed}/${inScope.length}` },
  items: results,
};
mkdirSync(BENCHMARK_DIR, { recursive: true });
const path = `${BENCHMARK_DIR}/oracle-v2-${setName}-${startedAt.replace(/[:.]/g, "-")}.json`;
writeFileSync(path, `${JSON.stringify(file, (_key, value: unknown) => (typeof value === "bigint" ? value.toString() : value), 2)}\n`, { flag: "wx" });
process.stdout.write(`${path.slice(REPO_ROOT.length)}: ceiling ${passed}/${inScope.length}\n${results.map((entry) => `${entry.id} ${entry.outcome.result}${"reason" in entry.outcome ? ` ${entry.outcome.reason}` : ""}${entry.outcome.result === "FORK_FAILED" ? ` ${entry.outcome.fork.failure ?? entry.outcome.fork.planChecks.concat(entry.outcome.fork.executionChecks).filter((c) => !c.pass).map((c) => `${c.name}: want ${c.expected} got ${c.actual}`).join("; ")}` : ""}`).join("\n")}\n`);
