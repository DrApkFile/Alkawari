import { mkdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { TESTNET_REGISTRY, verifyPlan } from "@alkawari/core";
import * as planner from "@alkawari/planner";
import { devItem, loadDevSet } from "./lib/devSet.ts";
import { DEV_EVIDENCE_DIR, PLANNER_CALLS_DIR, REPO_ROOT } from "./lib/paths.ts";
import { loadPlannerConfig } from "./lib/plannerEnv.ts";
import { gitState } from "./lib/runFile.ts";

const DEV_OWNER = "0x00000000000000000000000000000000000A11cE";
const MS_PER_SECOND = 1000;

const ids = process.argv.slice(2);
if (ids.length === 0) throw new Error("usage: tsx eval/plan-dev.ts <dev item id>...");
const startedAt = new Date().toISOString();
const git = gitState();
const config = loadPlannerConfig();
const { set, sha256: devHash } = loadDevSet();
const items: unknown[] = [];
for (const id of ids) {
  const item = devItem(set, id);
  const result = await planner.runPlanner(
    { input: { sentence: item.text, addressBook: set.addressBook }, config, purpose: `dev iteration ${id}` },
    planner.nodePlannerDeps(PLANNER_CALLS_DIR, config.apiKey),
  );
  const now = BigInt(Math.floor(Date.now() / MS_PER_SECOND));
  const verdict = result.ok
    ? verifyPlan(result.output, {
        userText: item.text, connectedAddress: DEV_OWNER, addressBook: set.addressBook, environment: "testnet", now, registry: TESTNET_REGISTRY,
      })
    : null;
  const entry = {
    id,
    label: item.label,
    expected: item.expected,
    plannerOk: result.ok,
    plannerError: result.ok ? null : result.error.code,
    recordFile: result.recordPath === null ? null : relative(REPO_ROOT, result.recordPath),
    systemPromptHash: result.record.systemPromptHash,
    latencyMs: result.record.latencyMs,
    usage: result.record.usage,
    attempts: result.record.attempts.length,
    rawOutput: result.record.rawOutput,
    verifierNow: now.toString(),
    verifier: verdict === null ? null : verdict.ok ? { ok: true, summary: verdict.summary } : verdict,
  };
  items.push(entry);
  process.stdout.write(`${JSON.stringify(entry, null, 2)}\n`);
}
const file = {
  kind: "dev iteration",
  notice: "Dev set only (written by us, used for prompt iteration). Not a benchmark result.",
  gitCommit: git.commit,
  gitDirty: git.dirty,
  startedAt,
  finishedAt: new Date().toISOString(),
  model: planner.PLANNER_MODEL,
  provider: planner.PLANNER_PROVIDER,
  temperature: planner.PLANNER_TEMPERATURE,
  devSetHash: devHash,
  items,
};
mkdirSync(DEV_EVIDENCE_DIR, { recursive: true });
const path = join(DEV_EVIDENCE_DIR, `${startedAt.replace(/[:.]/g, "-")}.json`);
writeFileSync(path, `${JSON.stringify(file, null, 2)}\n`, { flag: "wx" });
process.stdout.write(`${relative(REPO_ROOT, path)}\n`);
