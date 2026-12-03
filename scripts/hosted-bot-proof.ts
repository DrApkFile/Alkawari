import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createPublicClient, http, type Hex, type PublicClient } from "viem";
import { baseSepolia, unichainSepolia } from "viem/chains";
import { delivery, parseWranglerRows, summarize, type ChainFacts, type SentRow } from "./hosted-bot-proof/delays.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const BOT_DIR = `${ROOT}packages/hosted-bot`;
const DATABASE = "alkawari-hosted-bot";
const CLIENTS = new Map<number, PublicClient>([
  [baseSepolia.id, createPublicClient({ transport: http(baseSepolia.rpcUrls.default.http[0]) })],
  [unichainSepolia.id, createPublicClient({ transport: http(unichainSepolia.rpcUrls.default.http[0]) })],
]);

function argument(name: string): string | null {
  const prefix = `--${name}=`;
  const found = process.argv.slice(2).find((arg) => arg.startsWith(prefix));
  return found === undefined ? null : found.slice(prefix.length);
}

function readSent(sinceMs: number): SentRow[] {
  const command = `SELECT event_key, chain_id, block_number, block_timestamp, sent_at_ms, message_id FROM sent WHERE sent_at_ms >= ${sinceMs} ORDER BY sent_at_ms`;
  const stdout = execFileSync("npx", ["wrangler", "d1", "execute", DATABASE, "--remote", "--json", "--command", command], { cwd: BOT_DIR, encoding: "utf8", env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
  return parseWranglerRows(stdout);
}

async function chainFacts(row: SentRow): Promise<ChainFacts> {
  const client = CLIENTS.get(row.chain_id);
  const hash = row.event_key.split(":")[1] as Hex;
  if (client === undefined) return { status: "not_found", blockNumber: null, blockTimestamp: null };
  try {
    const receipt = await client.getTransactionReceipt({ hash });
    const block = await client.getBlock({ blockNumber: receipt.blockNumber });
    return { status: receipt.status, blockNumber: receipt.blockNumber, blockTimestamp: block.timestamp };
  } catch {
    return { status: "not_found", blockNumber: null, blockTimestamp: null };
  }
}

async function main() {
  const since = argument("since");
  const health = argument("health");
  if (since === null || Number.isNaN(Date.parse(since))) throw new Error("usage: npx tsx scripts/hosted-bot-proof.ts --since=<ISO time before your payment> [--health=<Worker URL>]");
  const startedAt = new Date();
  const problems: string[] = [];
  let rows: SentRow[] = [];
  try {
    rows = readSent(Date.parse(since));
  } catch (error) {
    problems.push(`could not read the sent log with wrangler: ${error instanceof Error ? error.message.split("\n")[0] ?? "" : "error"}`);
  }
  const deliveries = await Promise.all(rows.map(async (row) => delivery(row, await chainFacts(row))));
  let healthBody: unknown = null;
  if (health !== null) {
    try {
      healthBody = await (await fetch(`${health.replace(/\/$/, "")}/health`)).json();
    } catch {
      problems.push("could not read /health");
    }
  }
  const summary = summarize(deliveries);
  if (summary.n === 0) problems.push("no delivered message with a matching chain timestamp since the given time");
  for (const item of deliveries) if (!item.timestampsAgree) problems.push(`${item.eventKey}: the logged block timestamp does not match the chain`);
  const gitCommit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  const record = { kind: "hosted-bot-delivery", gitCommit, startedAt: startedAt.toISOString(), finishedAt: new Date().toISOString(), since, ok: problems.length === 0, problems, summary, deliveries, health: healthBody };
  const out = `${ROOT}evidence/hosted-bot-delivery-${startedAt.toISOString().replace(/:/g, "-").replace(/\.\d{3}Z$/, "Z")}.json`;
  writeFileSync(out, `${JSON.stringify(record, null, 2)}\n`);
  process.stdout.write(`${record.ok ? "PASS" : "FAIL"}: ${summary.n} delivered; delay min ${summary.minSeconds ?? "—"} s, median ${summary.medianSeconds ?? "—"} s, max ${summary.maxSeconds ?? "—"} s. Wrote ${out}\n`);
  for (const problem of problems) process.stdout.write(`  - ${problem}\n`);
  process.exitCode = record.ok ? 0 : 1;
}

await main();
