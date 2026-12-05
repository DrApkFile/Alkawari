import type { Page } from "@playwright/test";
import { decodeFunctionData, encodeAbiParameters, encodeEventTopics, erc20Abi, numberToHex, type Hex } from "viem";
import { GOALS_ABI } from "@alkawari/core/goals";
import { z } from "zod";
import { GOAL_TEST_EXECUTOR, GOAL_TEST_OWNER, goalContext } from "../../packages/core/test/goals/fixture.ts";
import { APPROVAL_TX, RESUME_TX } from "./completenessWallet.ts";

const rpc = z.strictObject({ jsonrpc: z.literal("2.0"), id: z.number(), method: z.string(), params: z.array(z.unknown()).optional() });
const transaction = z.strictObject({ from: z.string(), to: z.string(), data: z.string().transform((value) => value as Hex), value: z.string().optional(), chainId: z.string().optional() });
const HASH = `0x${"b7".repeat(32)}` as const;
const hex = numberToHex;
export async function mockGoalsWalletRpc(page: Page) {
  let createdConfirmed = false;
  let approved = false;
  const calls: { readonly method: string; readonly params: readonly unknown[] }[] = [];
  await page.route("https://sepolia.base.org/**", async (route) => {
    const body: unknown = route.request().postDataJSON();
    const requests = (Array.isArray(body) ? body : [body]).map((item) => rpc.parse(item));
    const replies = await Promise.all(requests.map(async (request) => {
      const params = request.params ?? [];
      calls.push({ method: request.method, params });
      const block = { number: "0x64", timestamp: hex(goalContext().now), hash: HASH, parentHash: HASH, transactions: [], gasLimit: "0x1000000", gasUsed: "0x1", baseFeePerGas: "0x1", logsBloom: `0x${"00".repeat(256)}` };
      let result: unknown = null;
      if (request.method === "eth_blockNumber") result = "0x64";
      else if (request.method === "eth_getBlockByNumber") result = block;
      else if (request.method === "eth_call") {
        const argument = params[0];
        const data: unknown = typeof argument === "object" && argument !== null ? Reflect.get(argument, "data") : null;
        result = typeof data === "string" && data.startsWith("0xdd62ed3e") ? encodeAbiParameters([{ type: "uint256" }], [approved ? 210_000_000n : 0n]) : "0x";
      } else if (request.method === "eth_getTransactionByHash" || request.method === "eth_getTransactionReceipt") {
        const hash = params[0];
        const raw = await page.evaluate((key) => localStorage.getItem(key), `e2e.transaction:${String(hash)}`).catch(() => null);
        if (raw !== null) {
          const sent = transaction.parse(JSON.parse(raw));
          const confirmed = hash === APPROVAL_TX || createdConfirmed;
          if (request.method === "eth_getTransactionByHash") result = { hash, ...sent, input: sent.data, value: sent.value ?? "0x0", nonce: "0x0", gas: "0x100000", gasPrice: "0x1", blockHash: confirmed ? HASH : null, blockNumber: confirmed ? "0x64" : null, transactionIndex: "0x0", type: "0x0", v: "0x1b", r: "0x1", s: "0x1" };
          else if (confirmed) {
            let topics: readonly Hex[];
            let data: Hex;
            if (hash === APPROVAL_TX) {
              const decoded = decodeFunctionData({ abi: erc20Abi, data: sent.data });
              if (decoded.functionName !== "approve") throw new Error("Wrong approval");
              topics = encodeEventTopics({ abi: erc20Abi, eventName: "Approval", args: { owner: GOAL_TEST_OWNER, spender: GOAL_TEST_EXECUTOR } }) as Hex[];
              data = encodeAbiParameters([{ type: "uint256" }], [decoded.args[1]]);
              approved = true;
            } else {
              const decoded = decodeFunctionData({ abi: GOALS_ABI, data: sent.data });
              if (decoded.functionName !== "createPlan") throw new Error("Wrong goals create call");
              topics = encodeEventTopics({ abi: GOALS_ABI, eventName: "GoalPlanCreated", args: { planId: 9n, owner: GOAL_TEST_OWNER, summaryHash: decoded.args[0].summaryHash } }) as Hex[];
              data = "0x";
            }
            const log = { address: sent.to, topics, data, blockNumber: "0x64", blockHash: HASH, logIndex: "0x0", transactionHash: hash, transactionIndex: "0x0", removed: false };
            result = { blockHash: HASH, blockNumber: "0x64", contractAddress: null, cumulativeGasUsed: "0x1", effectiveGasPrice: "0x1", from: sent.from, to: sent.to, gasUsed: "0x1", logs: [log], logsBloom: `0x${"00".repeat(256)}`, status: "0x1", transactionHash: hash, transactionIndex: "0x0", type: "0x2" };
          }
        }
      }
      return { jsonrpc: "2.0", id: request.id, result };
    }));
    await route.fulfill({ contentType: "application/json", body: JSON.stringify(Array.isArray(body) ? replies : replies[0]) });
  });
  return { confirmCreate: () => { createdConfirmed = true; }, calls, createHash: RESUME_TX };
}
