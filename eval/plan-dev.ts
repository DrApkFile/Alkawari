import { TESTNET_REGISTRY, verifyPlan } from "@alkawari/core";
import { nodePlannerDeps, runPlanner } from "@alkawari/planner";
import { devItem, loadDevSet } from "./lib/devSet.ts";
import { PLANNER_CALLS_DIR } from "./lib/paths.ts";
import { loadPlannerConfig } from "./lib/plannerEnv.ts";

const DEV_OWNER = "0x00000000000000000000000000000000000A11cE";

const ids = process.argv.slice(2);
if (ids.length === 0) throw new Error("usage: tsx eval/plan-dev.ts <dev item id>...");
const config = loadPlannerConfig();
const { set } = loadDevSet();
for (const id of ids) {
  const item = devItem(set, id);
  const result = await runPlanner(
    { input: { sentence: item.text, addressBook: set.addressBook }, config, purpose: `dev iteration ${id}` },
    nodePlannerDeps(PLANNER_CALLS_DIR, config.apiKey),
  );
  const verdict = result.ok
    ? verifyPlan(result.output, {
        userText: item.text,
        connectedAddress: DEV_OWNER,
        addressBook: set.addressBook,
        environment: "testnet",
        now: BigInt(Math.floor(Date.now() / 1000)),
        registry: TESTNET_REGISTRY,
      })
    : null;
  process.stdout.write(`${JSON.stringify({
    id,
    label: item.label,
    plannerOk: result.ok,
    error: result.ok ? null : result.error.code,
    record: result.recordPath,
    latencyMs: result.record.latencyMs,
    usage: result.record.usage,
    attempts: result.record.attempts.length,
    rawOutput: result.record.rawOutput,
    verifier: verdict === null ? null : verdict.ok ? { ok: true, summary: verdict.summary } : verdict,
  }, null, 2)}\n`);
}
