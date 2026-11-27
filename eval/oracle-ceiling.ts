import { mkdirSync, writeFileSync } from "node:fs";
import { TESTNET_REGISTRY, verifyPlan } from "@alkawari/core";
import { BENCH_CONTEXT } from "./lib/benchContext.ts";
import { loadLabels, type LabelItem } from "./lib/labels.ts";
import { BENCHMARK_DIR, REPO_ROOT } from "./lib/paths.ts";
import { gitState } from "./lib/runFile.ts";
import { startBaseSepoliaFork } from "./lib/fork.ts";

type OracleOutcome =
  | { readonly result: "NOT_EXPRESSIBLE"; readonly reason: string }
  | { readonly result: "VERIFIER_REFUSED"; readonly reason: string; readonly field: string }
  | { readonly result: "FORK_TEST_NOT_BUILT"; readonly reason: string; readonly summary: string };

async function forkNow(): Promise<{ now: bigint; forkBlock: bigint }> {
  const fork = await startBaseSepoliaFork();
  fork.stop();
  return { now: fork.forkBlockTimestamp, forkBlock: fork.forkBlock };
}

function judge(item: LabelItem, now: bigint): OracleOutcome {
  const oracle = item.oracle;
  if (oracle === null) throw new Error(`${item.id} is IN_SCOPE with no oracle spec`);
  if (oracle.plan === null) return { result: "NOT_EXPRESSIBLE", reason: oracle.readFromText };
  const verdict = verifyPlan(oracle.plan, {
    userText: "", connectedAddress: BENCH_CONTEXT.connectedAddress, addressBook: BENCH_CONTEXT.addressBook, environment: "testnet", now, registry: TESTNET_REGISTRY,
  });
  if (!verdict.ok) return { result: "VERIFIER_REFUSED", reason: verdict.reason, field: verdict.field };
  return { result: "FORK_TEST_NOT_BUILT", reason: "the oracle fork test for hand-written plans is not built; a verified plan is not yet a passing oracle item", summary: verdict.summary };
}

const startedAt = new Date().toISOString();
const git = gitState();
const labels = loadLabels();
const inScope = labels.items.filter((item) => item.labels.agent.label === "IN_SCOPE");
const withPlans = inScope.filter((item) => item.oracle !== null && item.oracle.plan !== null);
const chain = withPlans.length > 0 ? await forkNow() : null;
const results = inScope.map((item) => ({ id: item.id, set: item.set, oracle: item.oracle, outcome: judge(item, chain?.now ?? 0n) }));
const passed = 0;
const file = {
  kind: "oracle ceiling",
  notice: "Hand-written plans for every stage-1 IN_SCOPE item, run through the verifier (and a fork test where one exists) before any model run. No model was called.",
  gitCommit: git.commit,
  gitDirty: git.dirty,
  startedAt,
  labelsStage: labels.stage,
  fork: chain === null ? "not started: no item had a plan to run" : { chain: "Base Sepolia (anvil fork)", ...chain },
  ceiling: { passed, inScope: inScope.length, text: `${passed}/${inScope.length}` },
  items: results,
};
mkdirSync(BENCHMARK_DIR, { recursive: true });
const path = `${BENCHMARK_DIR}/oracle-${startedAt.replace(/[:.]/g, "-")}.json`;
writeFileSync(path, `${JSON.stringify(file, (_key, value: unknown) => (typeof value === "bigint" ? value.toString() : value), 2)}\n`, { flag: "wx" });
process.stdout.write(`${path.slice(REPO_ROOT.length)}: ceiling ${passed}/${inScope.length}; ${results.map((entry) => `${entry.id} ${entry.outcome.result}`).join(", ")}\n`);
