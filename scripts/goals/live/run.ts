import { appendFileSync } from "node:fs";
import { encodeAbiParameters, encodeFunctionData, erc20Abi, keccak256, parseEventLogs } from "viem";
import { GOALS_ABI } from "@alkawari/core/goals";
import { z } from "zod";
import { readFeeCredit } from "../../../app/src/lib/ruleHealthLive.ts";
import { OUT, addresses, append, network, state, write } from "./context.ts";
import { browser } from "./browser.ts";
import { collect, snapshot } from "./observe.ts";
import { send } from "./sign.ts";
import { awaitOrigin } from "./wait.ts";

async function main() {
  const [action, argument] = process.argv.slice(2);
  if (action === "await-origin") { await awaitOrigin(z.coerce.number().int().min(1).max(5).parse(argument)); return; }
  if (action === "create" || action === "policy" || action === "cancel" || action === "show") { await browser(action, z.enum(["base", "priority", "shared"]).parse(argument)); return; }
  if (action === "snapshot") { await snapshot(z.string().regex(/^[a-z0-9-]+$/).parse(argument)); return; }
  if (action === "collect") { console.log(JSON.stringify(await collect(), (_key, value: unknown) => typeof value === "bigint" ? value.toString() : value)); return; }
  if (action === "trigger") {
    const index = z.coerce.number().int().min(1).max(5).parse(argument);
    const credit = await readFeeCredit(5318007, network(84532).target.engine);
    if (credit.balance === null || credit.reserves === null || credit.debt !== 0n || credit.balance + credit.reserves < 50_000_000_000_000_000n) throw new Error("Engine funding must be reviewed before another origin payment");
    const { client, target } = network(84532);
    const funds = await client.readContract({ address: target.token, abi: erc20Abi, functionName: "balanceOf", args: [addresses.funder] });
    if (funds < 20_000n) throw new Error("Insufficient bounded proof funding");
    const hash = await send(`origin-${index}`, 84532, target.token, encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [addresses.owner, 20_000n] }), "funder");
    const receipt = await client.waitForTransactionReceipt({ hash, timeout: 90_000 });
    const transfer = parseEventLogs({ abi: erc20Abi, eventName: "Transfer", logs: receipt.logs, strict: true }).find((event) => event.address.toLowerCase() === target.token.toLowerCase() && event.args.from === addresses.funder && event.args.to === addresses.owner && event.args.value === 20_000n);
    if (receipt.status !== "success" || transfer === undefined) throw new Error("Real origin Transfer receipt did not match");
    const key = keccak256(encodeAbiParameters([{ type: "uint256" }, { type: "uint256" }, { type: "uint256" }], [84532n, BigInt(hash), BigInt(transfer.logIndex)]));
    write(`origin-${index}`, { hash, blockNumber: receipt.blockNumber, logIndex: transfer.logIndex, triggerKey: key, from: addresses.funder, to: addresses.owner, amount: 20_000n });
    console.log(JSON.stringify({ origin: index, hash, triggerKey: key })); return;
  }
  if (action === "revoke") {
    const chainId = z.coerce.number().pipe(z.union([z.literal(84532), z.literal(1301)])).parse(argument);
    const { target, client } = network(chainId);
    const active = Object.values(state().plans).filter((plan) => plan.chainId === chainId);
    for (const plan of active) {
      const data = await client.readContract({ address: target.executor, abi: GOALS_ABI, functionName: "getPlan", args: [BigInt(plan.id)] });
      if (!data.cancelled) throw new Error("Cancel active proof plans before revoking");
    }
    const hash = await send(`revoke-${chainId}`, chainId, target.token, encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [target.executor, 0n] }));
    const receipt = await client.waitForTransactionReceipt({ hash, timeout: 90_000 });
    if (receipt.status !== "success") throw new Error("Revocation reverted");
    write(`revoke-${chainId}`, { hash, blockNumber: receipt.blockNumber }); return;
  }
  throw new Error("Use create, policy, cancel, show, snapshot, collect, trigger or revoke");
}

try { await main(); } catch (error) {
  const failure = { at: new Date().toISOString(), arguments: process.argv.slice(2), name: error instanceof Error ? error.name : "UnknownError", message: error instanceof Error ? error.message.split("\n")[0] : "Unknown failure" };
  append("failures", failure); appendFileSync(`${OUT}/failure-names.log`, `${failure.name}\n`);
  console.error(JSON.stringify(failure)); process.exitCode = 1;
}
