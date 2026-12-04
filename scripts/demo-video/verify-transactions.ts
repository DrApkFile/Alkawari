import { readFileSync, writeFileSync } from "node:fs";
import { createPublicClient, http, parseEventLogs, type Hex } from "viem";
import { baseSepolia, unichainSepolia } from "viem/chains";
import { z } from "zod";
import { EVIDENCE } from "./settings.ts";
import { rpcUrl } from "./provider.ts";
import { ENGINE_EVENTS_ABI, EXECUTOR_EVENTS_ABI } from "../../app/src/lib/abi.ts";
import { lasna } from "../../app/src/lib/chains.ts";

process.loadEnvFile("contracts/.env");
const txSchema = z.strictObject({ at: z.string(), chainId: z.number(), hash: z.string().regex(/^0x[0-9a-fA-F]{64}$/), from: z.string().optional(), to: z.string().optional(), data: z.string().optional() });
const txs = readFileSync(`${EVIDENCE}/transactions.jsonl`, "utf8").trim().split("\n").map((line) => txSchema.parse(JSON.parse(line) as unknown));
const payerHash = process.argv[2];
if (payerHash !== undefined) txs.push(txSchema.parse({ at: new Date().toISOString(), chainId: 84532, hash: payerHash }));
const links = z.array(z.strictObject({ text: z.string().nullable(), href: z.string() }));
const execution = z.strictObject({ at: z.string(), ruleHref: z.string(), text: z.string(), links }).parse(JSON.parse(readFileSync(`${EVIDENCE}/execution-observed.json`, "utf8")) as unknown);
const watches = z.array(z.strictObject({ kind: z.string(), href: z.string(), text: z.string(), links })).parse(JSON.parse(readFileSync(`${EVIDENCE}/watch-observed.json`, "utf8")) as unknown);
for (const observed of [execution, ...watches]) {
  for (const link of observed.links) {
    const url = new URL(link.href);
    const hash = url.pathname.split("/").at(-1);
    const chainId = url.hostname === "sepolia.uniscan.xyz" ? 1301 : 84532;
    if (!txs.some((tx) => tx.hash === hash)) txs.push(txSchema.parse({ at: new Date().toISOString(), chainId, hash }));
  }
}
const records = [];

for (const tx of txs) {
  const chain = tx.chainId === 84532 ? baseSepolia : tx.chainId === 1301 ? unichainSepolia : null;
  if (chain === null) throw new Error("Unsupported recorded transaction chain");
  const client = createPublicClient({ chain, transport: http(rpcUrl(chain.id)) });
  const receipt = await client.getTransactionReceipt({ hash: tx.hash as Hex });
  const block = await client.getBlock({ blockNumber: receipt.blockNumber });
  records.push({ checkedAt: new Date().toISOString(), chainId: chain.id, blockTimestamp: block.timestamp, receipt });
  console.log(JSON.stringify({ hash: tx.hash, status: receipt.status, block: receipt.blockNumber.toString() }));
}

writeFileSync(`${EVIDENCE}/transaction-receipts.json`, `${JSON.stringify(records, (_key, value: unknown) => typeof value === "bigint" ? value.toString() : value, 2)}\n`);
const created = records.flatMap((record) => parseEventLogs({ abi: EXECUTOR_EVENTS_ABI, eventName: "RuleCreated", logs: record.receipt.logs }).map((log) => `${record.chainId}:${log.address.toLowerCase()}:${log.args.ruleId.toString()}`));
const engine = createPublicClient({ chain: lasna, transport: http("https://lasna-rpc.rnk.dev/") });
const head = await engine.getBlockNumber();
const logs = await engine.getLogs({ address: "0x1222F30d72E3f02393De018B0F918891a7e725CE", events: ENGINE_EVENTS_ABI, fromBlock: head - 10_000n, toBlock: head, strict: true });
const matching = logs.filter((log) => created.includes(`${log.args.chainId.toString()}:${log.args.executor.toLowerCase()}:${log.args.ruleId.toString()}`));
writeFileSync(`${EVIDENCE}/engine-events.json`, `${JSON.stringify({ checkedAt: new Date().toISOString(), head, events: matching }, (_key, value: unknown) => typeof value === "bigint" ? value.toString() : value, 2)}\n`);
if (records.some((record) => record.receipt.status !== "success")) process.exitCode = 1;
