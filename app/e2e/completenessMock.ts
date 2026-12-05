import type { Page } from "@playwright/test";
import { decodeFunctionData, encodeAbiParameters, encodeEventTopics, encodeFunctionData, encodeFunctionResult, erc20Abi, getAddress, numberToHex, parseAbi, type Hex } from "viem";
import { GET_RULE_VIEW_ABI, TESTNET_REGISTRY } from "@alkawari/core";
import { viewOf, storeAsExecutor } from "../../packages/core/test/chainStore.ts";
import { z } from "zod";
import { EXECUTOR_EVENTS_ABI } from "../src/lib/abi.ts";
import { discoveryTargets } from "../src/lib/discoveryLive.ts";
import { SYSTEM_CONTRACT } from "../src/lib/server/status/report.ts";
import { CHAIN_NOW, OWNER, SAVINGS, currentRule } from "./chainMock.ts";
import { APPROVAL_TX, FEE_TX, PAUSE_TX, RESUME_TX } from "./completenessWallet.ts";

const schema = z.strictObject({ id: z.number(), jsonrpc: z.literal("2.0"), method: z.string(), params: z.array(z.unknown()).optional() });
const METHODS = parseAbi(["function ruleCount() view returns (uint256)", "function _SERVICE_PROVIDER() view returns (address)", "function reserves(address) view returns (uint256)", "function debt(address) view returns (uint256)", "function pauseRule(uint256 ruleId_)", "function resumeRule(uint256 ruleId_)", "function depositTo(address) payable"]);
const ABI = [...GET_RULE_VIEW_ABI, ...METHODS, ...erc20Abi] as const;
const CREATED_TX = `0x${"a0".repeat(32)}` as const;
const BLOCK_HASH = `0x${"b0".repeat(32)}` as const;
const WORD = [{ type: "uint256" }] as const;
const hex = numberToHex;

export async function mockCompletenessChains(page: Page) {
  const fixture = currentRule();
  const stored = storeAsExecutor(fixture.verified.plan, OWNER);
  let paused = false;
  const confirmed = new Set<Hex>();
  const targets = discoveryTargets(false);
  const base = targets.find((item) => item.chainId === 84532);
  if (base === undefined) throw new Error("Missing Base test executor");
  const baseExecutor = base.executor;
  const token = TESTNET_REGISTRY.chains.find((item) => item.chainId === 84532)?.tokens[0]?.address;
  if (token === undefined) throw new Error("Missing Base test token");

  function approvalLog() {
    return { ...event("RulePaused", APPROVAL_TX, 84532), address: token, topics: encodeEventTopics({ abi: erc20Abi, eventName: "Approval", args: { owner: OWNER, spender: baseExecutor } }), data: encodeAbiParameters(WORD, [3_000_000n]) };
  }

  function event(name: "RuleCreated" | "RulePaused" | "RuleResumed", hash: Hex, chainId: number) {
    const target = targets.find((item) => item.chainId === chainId);
    if (target === undefined) throw new Error("Missing mock executor");
    const topics = encodeEventTopics({ abi: EXECUTOR_EVENTS_ABI, eventName: name, args: { ruleId: 1n, ...(name === "RuleCreated" ? { owner: OWNER } : {}) } });
    const data = name === "RuleCreated" ? fixture.logData.data : "0x";
    return { address: target.executor, topics, data, blockNumber: hex(target.deployBlock + (name === "RuleCreated" ? 1n : 5n)), blockHash: BLOCK_HASH, logIndex: "0x0", transactionHash: hash, transactionIndex: "0x0", removed: false };
  }

  await page.route(/https:\/\/(sepolia\.base\.org|sepolia\.unichain\.org|lasna-rpc\.rnk\.dev)\//, async (route) => {
    const chainId = route.request().url().includes("lasna") ? 5318007 : route.request().url().includes("unichain") ? 1301 : 84532;
    const target = targets.find((item) => item.chainId === chainId);
    const head = target === undefined ? 9_865_660n : target.deployBlock + 10n + BigInt(confirmed.size);
    const block = { number: hex(head), timestamp: hex(CHAIN_NOW), hash: BLOCK_HASH, parentHash: BLOCK_HASH, transactions: [], gasLimit: "0x1000000", gasUsed: "0x1", baseFeePerGas: "0x1", logsBloom: `0x${"00".repeat(256)}` };
    const body: unknown = route.request().postDataJSON();
    const requests = (Array.isArray(body) ? body : [body]).map((raw) => schema.parse(raw));
    const replies = requests.map((request) => {
      const params = request.params ?? [];
      let result: unknown = null;
      if (request.method === "eth_blockNumber") result = hex(head);
      else if (request.method === "eth_getBlockByNumber") result = block;
      else if (request.method === "eth_getBalance") result = hex(10n ** 17n);
      else if (request.method === "eth_getLogs") result = chainId === 84532 ? [event("RuleCreated", CREATED_TX, chainId), ...[...confirmed].filter((hash) => hash === PAUSE_TX || hash === RESUME_TX).map((hash) => event(hash === PAUSE_TX ? "RulePaused" : "RuleResumed", hash, chainId))] : [];
      else if (request.method === "eth_getTransactionByHash") {
        const hash = params[0];
        const input = hash === APPROVAL_TX ? encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [base.executor, 3_000_000n] }) : hash === FEE_TX ? encodeFunctionData({ abi: METHODS, functionName: "depositTo", args: [base.executor] }) : encodeFunctionData({ abi: METHODS, functionName: hash === PAUSE_TX ? "pauseRule" : "resumeRule", args: [1n] });
        result = { hash, from: OWNER, to: hash === APPROVAL_TX ? token : hash === FEE_TX ? base.callbackProxy : target?.executor, input, nonce: "0x0", value: hash === FEE_TX ? hex(10n ** 15n) : "0x0", gas: "0x100000", gasPrice: "0x1", blockHash: confirmed.has(hash as Hex) ? BLOCK_HASH : null, blockNumber: confirmed.has(hash as Hex) ? hex(head - 5n) : null, transactionIndex: "0x0", type: "0x0", v: "0x1b", r: "0x1", s: "0x1" };
      } else if (request.method === "eth_getTransactionReceipt") {
        const hash = params[0];
        if (typeof hash === "string" && (confirmed.has(hash as Hex) || hash === CREATED_TX) && target !== undefined) result = { blockHash: BLOCK_HASH, blockNumber: hex(head - 5n), contractAddress: null, cumulativeGasUsed: "0x1", effectiveGasPrice: "0x1", from: OWNER, gasUsed: "0x1", logs: hash === APPROVAL_TX ? [approvalLog()] : hash === FEE_TX ? [] : [event(hash === CREATED_TX ? "RuleCreated" : hash === PAUSE_TX ? "RulePaused" : "RuleResumed", hash as Hex, chainId)], logsBloom: `0x${"00".repeat(256)}`, status: "0x1", to: hash === APPROVAL_TX ? token : hash === FEE_TX ? base.callbackProxy : target.executor, transactionHash: hash, transactionIndex: "0x0", type: "0x2" };
      } else if (request.method === "eth_call") {
        const argument = params[0];
        const raw: unknown = typeof argument === "object" && argument !== null ? Reflect.get(argument, "data") : null;
        const input = typeof raw === "string" ? raw as Hex : "0x";
        try {
          const call = decodeFunctionData({ abi: ABI, data: input });
          if (call.functionName === "getRule") {
            const rule = { ...fixture.rule, paused, owner: getAddress(chainId === 84532 && call.args[0] === 1n ? OWNER : SAVINGS) };
            const view = { ...viewOf(stored, CHAIN_NOW - 60n), ...rule };
            result = encodeFunctionResult({ abi: GET_RULE_VIEW_ABI, functionName: "getRule", result: view });
          } else if (call.functionName === "ruleCount") result = encodeAbiParameters(WORD, [2n]);
          else if (call.functionName === "_SERVICE_PROVIDER") result = encodeAbiParameters([{ type: "address" }], [target?.callbackProxy ?? SYSTEM_CONTRACT]);
          else if (call.functionName === "reserves") result = encodeAbiParameters(WORD, [10n ** 17n]);
          else if (call.functionName === "debt") result = encodeAbiParameters(WORD, [0n]);
          else if (call.functionName === "allowance") result = encodeAbiParameters(WORD, [confirmed.has(APPROVAL_TX) ? 3_000_000n : 0n]);
          else if (call.functionName === "balanceOf") result = encodeAbiParameters(WORD, [10_000_000n]);
          else result = "0x";
        } catch { result = "0x"; }
      }
      return { jsonrpc: "2.0", id: request.id, result };
    });
    await route.fulfill({ contentType: "application/json", body: JSON.stringify(Array.isArray(body) ? replies : replies[0]) });
  });
  return { confirm: (action: "pause" | "resume" | "approve" | "fee") => { if (action === "pause" || action === "resume") paused = action === "pause"; confirmed.add(action === "pause" ? PAUSE_TX : action === "resume" ? RESUME_TX : action === "approve" ? APPROVAL_TX : FEE_TX); }, target: base, registry: TESTNET_REGISTRY };
}
