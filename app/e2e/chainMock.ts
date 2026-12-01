import type { Route } from "@playwright/test";
import { z } from "zod";
import { encodeAbiParameters, encodeEventTopics, encodeFunctionResult, numberToHex, type Hex } from "viem";
import { encodeCreateRule, GET_RULE_ABI, TESTNET_REGISTRY, verifyPlan, type ChainRule, type VerifyAccepted } from "@alkawari/core";
import { storeAsExecutor } from "../../packages/core/test/chainStore.ts";
import { EXECUTOR_EVENTS_ABI } from "../src/lib/abi.ts";

export const OWNER = "0x2B40C3271B664f096D888569577dA82bFF6Cf234";
export const SAVINGS = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
export const EXECUTOR = "0x697ee576c5909c06Cf2326924d31a8b0a2273750";
export const CHAIN_NOW = 1_795_830_000n;
export const CREATED_BLOCK = 64_541_088n;
export const RULE_ID = 7n;
export const CREATE_TX: Hex = `0x${"c1".repeat(32)}`;
export const BOOK = [{ label: "savings", address: SAVINGS }];

export const fixedPlan = (perDay: string) => ({
  kind: "plan",
  trigger: { type: "token_received", network: "base", token: "USDC", minAmount: null },
  action: { type: "send_fixed", network: "base", token: "USDC", amount: "1", recipient: "book:savings" },
  limits: { perRun: "1", perDay, expiresInDays: 10, maxRuns: null },
});

export function currentRule(): { readonly verified: VerifyAccepted; readonly rule: ChainRule; readonly logData: { topics: Hex[]; data: Hex } } {
  const verified = verifyPlan(fixedPlan("2"), { userText: "pay savings", connectedAddress: OWNER, addressBook: BOOK, environment: "testnet", now: CHAIN_NOW - 3600n, registry: TESTNET_REGISTRY });
  if (!verified.ok) throw new Error(verified.reason);
  const stored = storeAsExecutor(verified.plan, OWNER);
  const rule = { ...stored.rule, spentInDay: 2_000_000n, dayIndex: CHAIN_NOW / 86_400n, runs: 2 };
  const topics = encodeEventTopics({ abi: EXECUTOR_EVENTS_ABI, eventName: "RuleCreated", args: { ruleId: RULE_ID, owner: OWNER } });
  const c = stored.created;
  const data = encodeAbiParameters(
    [{ type: "uint8" }, { type: "uint256" }, { type: "address" }, { type: "uint256" }, { type: "uint256" }, { type: "uint256" }, { type: "uint64" }, { type: "uint64" }, { type: "uint64" }],
    [c.triggerKind, c.triggerChainId, c.triggerContract, 0n, 0n, c.minAmount, c.everySeconds, 0n, c.expiresAt],
  );
  return { verified, rule, logData: { topics: topics as Hex[], data } };
}

export function signedRecordScript(verified: VerifyAccepted): string {
  const record = {
    chainId: 84532, ruleId: RULE_ID.toString(), summary: verified.summary, createRuleData: encodeCreateRule(verified.plan).data,
    notes: { limitsSource: verified.plan.limitsSource, approvalDays: verified.plan.approval.days.toString() },
    createTxHash: CREATE_TX, createdBlock: CREATED_BLOCK.toString(),
  };
  return `localStorage.setItem("alkawari.signedRules.v1", ${JSON.stringify(JSON.stringify([record]))});`;
}

interface RpcCall {
  readonly id: number;
  readonly method: string;
  readonly params: readonly unknown[];
}

const hex = (value: bigint) => numberToHex(value);

function block(number: bigint) {
  return { number: hex(number), timestamp: hex(CHAIN_NOW), hash: `0x${"22".repeat(32)}`, parentHash: `0x${"21".repeat(32)}`, transactions: [], gasLimit: "0x1", gasUsed: "0x1", baseFeePerGas: "0x1", logsBloom: `0x${"00".repeat(256)}` };
}

const simulation = z.object({ blockStateCalls: z.array(z.object({ calls: z.array(z.unknown()) })) });

function simulated(param: unknown) {
  return simulation.parse(param).blockStateCalls.map((state, index) => ({
    ...block(CREATED_BLOCK + 11n + BigInt(index)),
    calls: state.calls.map(() => ({ status: "0x1", returnData: "0x", gasUsed: "0x1", logs: [] })),
  }));
}

export function answer(mock: ReturnType<typeof currentRule>, calls: string[]) {
  const log = { address: EXECUTOR, topics: mock.logData.topics, data: mock.logData.data, blockNumber: hex(CREATED_BLOCK), blockHash: `0x${"33".repeat(32)}`, logIndex: "0x0", transactionHash: CREATE_TX, transactionIndex: "0x0", removed: false };
  const reply = (request: RpcCall): unknown => {
    calls.push(request.method);
    switch (request.method) {
      case "eth_blockNumber":
        return hex(CREATED_BLOCK + 10n);
      case "eth_getBlockByNumber":
        return block(CREATED_BLOCK + 10n);
      case "eth_getLogs":
        return [log];
      case "eth_call":
        return encodeFunctionResult({ abi: GET_RULE_ABI, functionName: "getRule", result: mock.rule });
      case "eth_getTransactionReceipt":
        return {
          blockHash: `0x${"33".repeat(32)}`, blockNumber: hex(CREATED_BLOCK), contractAddress: null, cumulativeGasUsed: "0x1", effectiveGasPrice: "0x1", from: OWNER,
          gasUsed: "0x1", logs: [log], logsBloom: `0x${"00".repeat(256)}`, status: "0x1", to: EXECUTOR, transactionHash: CREATE_TX, transactionIndex: "0x0", type: "0x2",
        };
      case "eth_simulateV1":
        return simulated(request.params[0]);
      default:
        return undefined;
    }
  };
  return async (route: Route) => {
    const body: unknown = route.request().postDataJSON();
    const requests = (Array.isArray(body) ? body : [body]) as RpcCall[];
    const replies = requests.map((request) => {
      const result = reply(request);
      return result === undefined ? { jsonrpc: "2.0", id: request.id, error: { code: -32601, message: "not mocked" } } : { jsonrpc: "2.0", id: request.id, result };
    });
    await route.fulfill({ contentType: "application/json", body: JSON.stringify(Array.isArray(body) ? replies : replies[0]) });
  };
}

export async function emptyChain(route: Route) {
  const body: unknown = route.request().postDataJSON();
  const requests = (Array.isArray(body) ? body : [body]) as RpcCall[];
  const replies = requests.map((request) => ({
    jsonrpc: "2.0",
    id: request.id,
    result: request.method === "eth_getLogs" ? [] : request.method === "eth_blockNumber" ? hex(9_390_000n) : block(9_390_000n),
  }));
  await route.fulfill({ contentType: "application/json", body: JSON.stringify(Array.isArray(body) ? replies : replies[0]) });
}
