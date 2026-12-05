import { mkdir, writeFile } from "node:fs/promises";
import { getAddress } from "viem";
import { discoverNext, discoveryComplete, initialDiscovery } from "../../app/src/lib/discovery.ts";
import { discoveryIo, discoveryTargets } from "../../app/src/lib/discoveryLive.ts";
import { readRuleHealth } from "../../app/src/lib/ruleHealthLive.ts";

const owner = getAddress(process.argv[2] ?? "0x2B40C3271B664f096D888569577dA82bFF6Cf234");
const startedAt = new Date().toISOString();
const stamp = startedAt.replaceAll(":", "-").replaceAll(".", "-");
const result: Record<string, unknown> = { startedAt, owner, mode: "Public testnet reads only; no wallet provider, signature or transaction submission", passed: false };
try {
  const state = await discoverNext(discoveryIo, initialDiscovery(owner, discoveryTargets(false)));
  result["discovery"] = state;
  result["discoveryComplete"] = discoveryComplete(state);
  const rows = [];
  for (const target of discoveryTargets(false)) {
    const first = state.rules.find((row) => row.target.chainId === target.chainId);
    if (first === undefined) continue;
    const health = await readRuleHealth(target, first.ruleId);
    rows.push({ target, ruleId: first.ruleId, health });
  }
  result["healthReads"] = rows;
  result["passed"] = discoveryComplete(state) && rows.length > 0 && rows.every((row) => row.health.fees.every((fee) => fee.provider !== null && fee.balance !== null && fee.reserves !== null && fee.debt !== null));
} catch {
  result["error"] = "The public RPC read failed. No transaction was submitted; no missing value was replaced with zero.";
}
result["finishedAt"] = new Date().toISOString();
await mkdir("evidence/completeness", { recursive: true });
const path = `evidence/completeness/live-read-${stamp}.json`;
await writeFile(path, `${JSON.stringify(result, (_, value: unknown) => typeof value === "bigint" ? value.toString() : value, 2)}\n`);
process.stdout.write(`${JSON.stringify({ path, passed: result["passed"] })}\n`);
if (result["passed"] !== true) process.exitCode = 1;
