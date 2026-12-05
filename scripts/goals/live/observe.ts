import { existsSync, readFileSync } from "node:fs";
import { erc20Abi, parseEventLogs, type Log } from "viem";
import { GOALS_ABI } from "@alkawari/core/goals";
import { z } from "zod";
import { ENGINE_EVENTS_ABI, EXECUTOR_EVENTS_ABI } from "../../../app/src/lib/abi.ts";
import { publicClient } from "../../../app/src/lib/clients.ts";
import { readFeeCredit } from "../../../app/src/lib/ruleHealthLive.ts";
import { OUT, addresses, append, events, network, state, write } from "./context.ts";

const cursorSchema = z.record(z.string(), z.string().regex(/^\d+$/));
export async function collect() {
  const current = state();
  const file = `${OUT}/cursor.json`;
  const cursors = existsSync(file) ? cursorSchema.parse(JSON.parse(readFileSync(file, "utf8"))) : {};
  const rows = [];
  const seen = new Set(events().map((row) => `${row.chainId}:${row.hash}:${row.logIndex}`));
  for (const chainId of [84532, 1301, 5318007]) {
    const client = publicClient(chainId);
    const head = await client.getBlockNumber();
    const first = cursors[String(chainId)];
    if (first === undefined) { cursors[String(chainId)] = head.toString(); continue; }
    const target = network(chainId === 5318007 ? 84532 : chainId).target;
    const address = chainId === 5318007 ? target.engine : target.executor;
    const range = chainId === 84532 ? 200n : chainId === 1301 ? 1_000n : 10_000n;
    const logs: Log[] = [];
    for (let from = BigInt(first) + 1n; from <= head; from += range) logs.push(...await client.getLogs({ address, fromBlock: from, toBlock: from + range - 1n > head ? head : from + range - 1n }));
    const decoded = parseEventLogs({ abi: [...GOALS_ABI, ...EXECUTOR_EVENTS_ABI, ...ENGINE_EVENTS_ABI], logs, strict: true });
    for (const log of decoded) {
      const id: unknown = Reflect.get(log.args, "planId") ?? Reflect.get(log.args, "ruleId");
      const eventChain: unknown = Reflect.get(log.args, "chainId");
      const owner: unknown = Reflect.get(log.args, "owner");
      const belongs = owner === addresses.owner || typeof id === "bigint" && Object.values(current.plans).some((plan) => plan.id === id.toString() && plan.chainId === (chainId === 5318007 ? Number(eventChain) : chainId));
      if (!belongs) continue;
      const key = `${chainId}:${log.transactionHash}:${log.logIndex}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const row = { chainId, address: log.address, eventName: log.eventName, args: log.args, blockNumber: log.blockNumber, logIndex: log.logIndex, hash: log.transactionHash };
      rows.push(row); append("events", row);
    }
    cursors[String(chainId)] = head.toString();
  }
  write("cursor", cursors);
  if (!existsSync(`${OUT}/start-blocks.json`)) write("start-blocks", cursors);
  return rows;
}
export async function snapshot(label: string) {
  const chains = [];
  const recorded = state();
  for (const chainId of [84532, 1301]) {
    const { client, target } = network(chainId);
    const block = await client.getBlock();
    const wallets = [];
    for (const [role, address] of Object.entries(addresses)) {
      const usdc = await client.readContract({ address: target.token, abi: erc20Abi, functionName: "balanceOf", args: [address], blockNumber: block.number });
      const native = await client.getBalance({ address, blockNumber: block.number });
      wallets.push({ role, address, usdc, native });
    }
    const policy = await client.readContract({ address: target.executor, abi: GOALS_ABI, functionName: "getWalletPolicy", args: [addresses.owner], blockNumber: block.number });
    const allowance = await client.readContract({ address: target.token, abi: erc20Abi, functionName: "allowance", args: [addresses.owner, target.executor], blockNumber: block.number });
    const plans = [];
    for (const [stage, reference] of Object.entries(recorded.plans)) {
      if (reference.chainId !== chainId) continue;
      const args = [BigInt(reference.id)] as const;
      const plan = await client.readContract({ address: target.executor, abi: GOALS_ABI, functionName: "getPlan", args, blockNumber: block.number });
      const items = await client.readContract({ address: target.executor, abi: GOALS_ABI, functionName: "getItems", args, blockNumber: block.number });
      plans.push({ stage, id: reference.id, plan, items });
    }
    chains.push({ chainId, blockNumber: block.number, timestamp: block.timestamp, wallets, policy, allowance, plans, credit: await readFeeCredit(chainId, target.executor) });
  }
  const engineCredit = await readFeeCredit(5318007, network(84532).target.engine);
  const value = { classification: "real public testnet reads at recorded blocks", at: new Date().toISOString(), label, chains, engineCredit };
  write(`snapshot-${label}`, value);
  console.log(JSON.stringify({ snapshot: label, chains: chains.map((chain) => ({ chainId: chain.chainId, spent: chain.policy.spentInDay.toString(), balance: chain.wallets.find((wallet) => wallet.role === "owner")?.usdc.toString(), plans: chain.plans.map((plan) => ({ stage: plan.stage, paid: plan.plan.totalPaid.toString(), runs: plan.plan.runs.toString() })) })) }));
  return value;
}
