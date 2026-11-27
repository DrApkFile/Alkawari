import { relative } from "node:path";
import { getAddress } from "viem";
import { encodeApprove, encodeCreateRule, TESTNET_REGISTRY, verifyPlan } from "@alkawari/core";
import * as planner from "@alkawari/planner";
import { devItem, loadDevSet } from "./lib/devSet.ts";
import { startBaseSepoliaFork } from "./lib/fork.ts";
import { forkClients } from "./lib/forkClients.ts";
import { executionChecks, planChecks, smokeExpectation, wholeUsdc, type Check } from "./lib/oracle.ts";
import { PLANNER_CALLS_DIR, REPO_ROOT } from "./lib/paths.ts";
import { loadPlannerConfig } from "./lib/plannerEnv.ts";
import { gitState, writeRunFile } from "./lib/runFile.ts";
import { runOnFork, type ChainRun } from "./lib/smokeChain.ts";

const RUN_ID = "000-smoke";
const ITEM_ID = "dev-01";
const BASE_SEPOLIA = 84532;
const OWNER = getAddress("0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266");
const PAYER = getAddress("0x70997970C51812dc3A010C7d01b50e0d17dc79C8");

const startedAt = new Date().toISOString();
const git = gitState();
const { set, sha256: devHash } = loadDevSet();
const item = devItem(set, ITEM_ID);
const want = smokeExpectation.parse(item.expected);
const config = loadPlannerConfig();
const chain = TESTNET_REGISTRY.chains.find((entry) => entry.chainId === BASE_SEPOLIA);
if (chain === undefined) throw new Error("registry has no Base Sepolia");
const usdc = chain.tokens[0];
if (usdc === undefined) throw new Error("registry has no Base Sepolia USDC");

const fork = await startBaseSepoliaFork();
const result: Record<string, unknown> = { id: item.id, set: item.set, label: item.label, text: item.text };
let outcome = "failed";
let failure: string | null = null;
try {
  const called = await planner.runPlanner(
    { input: { sentence: item.text, addressBook: set.addressBook }, config, purpose: `run-${RUN_ID} ${item.id}` },
    planner.nodePlannerDeps(PLANNER_CALLS_DIR, config.apiKey),
  );
  const record = called.record;
  result["rawModelOutputHash"] = record.rawOutput === null ? null : planner.sha256(record.rawOutput);
  result["planner"] = {
    recordFile: called.recordPath === null ? null : relative(REPO_ROOT, called.recordPath),
    outcome: record.outcome, latencyMs: record.latencyMs, usage: record.usage, attempts: record.attempts,
    finishReason: record.finishReason, providerModel: record.providerModel, structuredOutput: record.structuredOutput,
  };
  if (!called.ok) throw new Error(`planner failed: ${called.error.code}`);
  const verdict = verifyPlan(called.output, {
    userText: item.text, connectedAddress: OWNER, addressBook: set.addressBook, environment: "testnet",
    now: fork.forkBlockTimestamp, registry: TESTNET_REGISTRY,
  });
  if (!verdict.ok) {
    result["verifierResult"] = verdict;
    outcome = "wrong";
    throw new Error(`verifier refused: ${verdict.reason} at ${verdict.field}`);
  }
  const createRule = encodeCreateRule(verdict.plan);
  result["verifierResult"] = { ok: true, summary: verdict.summary, approve: encodeApprove(verdict.plan), createRule: { chainId: createRule.chainId, to: createRule.to, data: createRule.data } };
  const plan: Check[] = planChecks(verdict.plan, verdict.summary, want);
  const clients = forkClients(fork.rpcUrl);
  const run: ChainRun = await runOnFork(clients, verdict.plan, {
    owner: OWNER, payer: PAYER, engine: chain.engine, callbackProxy: chain.callbackProxy, triggerToken: usdc.address, chainId: BASE_SEPOLIA,
  }, wholeUsdc(want.syntheticTrigger.amount));
  result["chain"] = run;
  const execution = executionChecks(run, want);
  const pass = [...plan, ...execution].every((entry) => entry.pass);
  result["oracleResult"] = { pass, planChecks: plan, executionChecks: execution };
  outcome = pass ? "correct_working" : "wrong";
} catch (error: unknown) {
  failure = error instanceof Error ? error.message : String(error);
} finally {
  fork.stop();
}
result["outcome"] = outcome;
result["failure"] = failure;

const path = writeRunFile(RUN_ID, {
  runId: RUN_ID,
  kind: "smoke",
  notice: "SMOKE RUN, NOT A BENCHMARK RESULT. One item from the dev set (written by us and used for prompt iteration), run end to end once to show the pipeline connects. It measures nothing.",
  gitCommit: git.commit,
  gitDirty: git.dirty,
  startedAt,
  finishedAt: new Date().toISOString(),
  model: planner.PLANNER_MODEL,
  provider: planner.PLANNER_PROVIDER,
  temperature: planner.PLANNER_TEMPERATURE,
  setHashes: { dev: devHash },
  environment: {
    kind: "local fork (anvil)", chain: "Base Sepolia", chainId: BASE_SEPOLIA, forkBlock: fork.forkBlock, forkBlockTimestamp: fork.forkBlockTimestamp,
    executor: chain.executor, engine: chain.engine, callbackProxy: chain.callbackProxy, usdc: usdc.address,
  },
  accounts: { owner: OWNER, payer: PAYER, note: "anvil default accounts #0 and #1 on the local fork; not real wallets. USDC balances were set by writing the token's balance slot on the fork." },
  simulated: [
    "The trigger payment is a real USDC transfer, but on the local fork, not on Base Sepolia.",
    "The Reactive leg did not run: the engine on Lasna is not part of a Base Sepolia fork. The callback was sent by impersonating the Base Sepolia callback proxy, passing the engine's address as reactive_ and the trigger key the engine computes, keccak256(abi.encode(chainId, txHash, logIndex)).",
    "Nothing in this run touched a live chain. Transaction hashes are local to the fork.",
  ],
  items: [result],
});
process.stdout.write(`${relative(REPO_ROOT, path)}: ${outcome}${failure === null ? "" : ` (${failure})`}\n`);
