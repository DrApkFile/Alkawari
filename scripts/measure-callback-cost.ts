import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createPublicClient, getAddress, http, type Address } from "viem";
import { z } from "zod";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const OUT = `${ROOT}evidence/callback-cost.json`;
const CHAINS: Readonly<Record<string, { readonly id: string; readonly rpc: string }>> = {
  "Base Sepolia": { id: "84532", rpc: "https://sepolia.base.org" },
  "Unichain Sepolia": { id: "1301", rpc: "https://sepolia.unichain.org" },
};

const addresses = z.record(z.string(), z.unknown()).parse(JSON.parse(readFileSync(`${ROOT}contracts/addresses.json`, "utf8")));
const executorOf = (chainId: string): Address => getAddress(z.object({ executor: z.string() }).loose().parse(addresses[chainId]).executor);

interface Sample {
  readonly run: string;
  readonly callbackTx: string;
  readonly block: string;
  readonly costWei: string;
}

function rows(): { readonly run: string; readonly chain: string; readonly tx: string; readonly block: bigint }[] {
  const [header, ...lines] = readFileSync(`${ROOT}evidence/loops.csv`, "utf8").trim().split("\n");
  const names = (header ?? "").split(",");
  const at = (cells: readonly string[], name: string) => cells[names.indexOf(name)] ?? "";
  return lines.map((line) => line.split(",")).map((cells) => ({ run: at(cells, "run"), chain: at(cells, "callbackChain"), tx: at(cells, "callbackTx"), block: BigInt(at(cells, "callbackBlock")) }));
}

async function main() {
  const samples: Record<string, Sample[]> = {};
  for (const row of rows()) {
    const chain = CHAINS[row.chain];
    if (chain === undefined) throw new Error(`no RPC for ${row.chain}`);
    const client = createPublicClient({ transport: http(chain.rpc) });
    const executor = executorOf(chain.id);
    const [before, after] = await Promise.all([client.getBalance({ address: executor, blockNumber: row.block - 1n }), client.getBalance({ address: executor, blockNumber: row.block })]);
    const list = samples[chain.id] ?? [];
    list.push({ run: row.run, callbackTx: row.tx, block: row.block.toString(), costWei: (before - after).toString() });
    samples[chain.id] = list;
  }
  const perChain = Object.fromEntries(Object.entries(samples).map(([chainId, list]) => {
    const costs = list.map((sample) => BigInt(sample.costWei));
    const max = costs.reduce((a, b) => (b > a ? b : a), 0n);
    return [chainId, { executor: executorOf(chainId), samples: list, n: list.length, maxCostWei: max.toString() }];
  }));
  const gitCommit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  const record = {
    kind: "callback-cost",
    method: "Executor ETH balance at the callback block minus at the block before, read over public RPC, for each callback row of evidence/loops.csv. The proxy charges the executor in the callback transaction.",
    generatedAt: new Date().toISOString(),
    gitCommit,
    chains: perChain,
  };
  writeFileSync(OUT, `${JSON.stringify(record, null, 2)}\n`);
  process.stdout.write(`wrote ${OUT}\n`);
}

await main();
