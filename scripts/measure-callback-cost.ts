import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isAddressEqual, type Hex } from "viem";
import { TESTNET_REGISTRY } from "@alkawari/core";
import { currentDeploymentFor } from "../app/src/lib/chains.ts";
import { publicClient } from "../app/src/lib/clients.ts";
import { PROOF } from "../app/src/lib/proof.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const OUT = `${ROOT}evidence/callback-cost.json`;

interface Sample {
  readonly run: string;
  readonly callbackTx: string;
  readonly block: string;
  readonly costWei: string;
}

async function main() {
  const current = TESTNET_REGISTRY.deployments.find((entry) => entry.current);
  if (current === undefined) throw new Error("no current deployment");
  const seen = new Set<string>();
  const samples: Record<string, Sample[]> = {};
  for (const run of PROOF.runs) {
    for (const tx of run.lines.flatMap((line) => line.txs)) {
      const deployment = tx.chainId === null ? null : currentDeploymentFor(tx.chainId);
      if (tx.chainId === null || deployment === null || seen.has(tx.hash.toLowerCase())) continue;
      seen.add(tx.hash.toLowerCase());
      const client = publicClient(tx.chainId);
      const receipt = await client.getTransactionReceipt({ hash: tx.hash as Hex });
      if (receipt.to === null || !isAddressEqual(receipt.to, deployment.callbackProxy)) continue;
      if (!receipt.logs.some((log) => isAddressEqual(log.address, deployment.executor))) continue;
      const [before, after] = await Promise.all([
        client.getBalance({ address: deployment.executor, blockNumber: receipt.blockNumber - 1n }),
        client.getBalance({ address: deployment.executor, blockNumber: receipt.blockNumber }),
      ]);
      const list = samples[String(tx.chainId)] ?? [];
      list.push({ run: run.anchor, callbackTx: tx.hash, block: receipt.blockNumber.toString(), costWei: (before - after).toString() });
      samples[String(tx.chainId)] = list;
    }
  }
  if (Object.keys(samples).length === 0) throw new Error(`no deployment ${current.deployment.toString()} callback in evidence/proof.json`);
  const chains = Object.fromEntries(Object.entries(samples).map(([chainId, list]) => {
    const executor = currentDeploymentFor(Number(chainId))?.executor ?? "";
    const max = list.map((sample) => BigInt(sample.costWei)).reduce((a, b) => (b > a ? b : a), 0n);
    return [chainId, { executor, samples: list, n: list.length, maxCostWei: max.toString() }];
  }));
  const record = {
    kind: "callback-cost",
    method: `Deployment ${current.deployment.toString()}: every transaction in evidence/proof.json sent to a chain's callback proxy that emitted an event from that chain's current executor (the prove-d3 runs: executed, refused and watch callbacks). Cost = the executor's ETH balance at the block before minus at the callback block, read over public RPC. The proxy charges the executor in the callback transaction.`,
    generatedAt: new Date().toISOString(),
    gitCommit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim(),
    deployment: current.deployment,
    chains,
  };
  writeFileSync(OUT, `${JSON.stringify(record, null, 2)}\n`);
  process.stdout.write(`wrote ${OUT}: ${Object.entries(chains).map(([chainId, entry]) => `${chainId} n=${entry.n.toString()} max ${entry.maxCostWei} wei`).join("; ")}\n`);
}

await main();
