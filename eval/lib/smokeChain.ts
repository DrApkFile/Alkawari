import { encodeAbiParameters, erc20Abi, keccak256, parseAbi, parseEventLogs, type Address, type Hash, type Hex } from "viem";
import { encodeApprove, encodeCreateRule, type VerifiedPlan } from "@alkawari/core";
import { asImpersonated, mined, type ForkClients } from "./forkClients.ts";
import { setUsdcBalance, usdcBalance } from "./usdc.ts";

export const EXECUTOR_ABI = parseAbi([
  "event RuleCreated(uint256 indexed ruleId, address indexed owner, uint8 triggerKind, uint256 triggerChainId, address triggerContract, uint256 topic1, uint256 topic2, uint256 minAmount, uint64 everySeconds, uint64 firstRunAt, uint64 expiresAt)",
  "event RuleExecuted(uint256 indexed ruleId, bytes32 indexed triggerKey, uint256 amount)",
  "event RuleRefused(uint256 indexed ruleId, bytes32 indexed triggerKey, uint8 reason)",
  "event Alert(uint256 indexed ruleId, bytes32 indexed triggerKey, uint256 observedAmount)",
  "function onTrigger(address reactive_, uint256 ruleId_, uint256 observedAmount_, bytes32 triggerKey_)",
]);

export interface SmokeActors {
  readonly owner: Address;
  readonly payer: Address;
  readonly engine: Address;
  readonly callbackProxy: Address;
  readonly triggerToken: Address;
  readonly chainId: number;
}

export interface ExecutorEvent {
  readonly name: string;
  readonly args: Readonly<Record<string, string>>;
}

export interface ChainRun {
  readonly approveTx: Hash | null;
  readonly createRuleTx: Hash;
  readonly ruleId: string;
  readonly paymentTx: Hash;
  readonly paymentLogIndex: number;
  readonly triggerKey: Hex;
  readonly callbackTx: Hash;
  readonly callbackEvents: readonly ExecutorEvent[];
  readonly recipientDelta: string;
}

function stringArgs(args: Readonly<Record<string, unknown>>): Record<string, string> {
  return Object.fromEntries(Object.entries(args).map(([key, value]) => [key, String(value)]));
}

async function send(clients: ForkClients, from: Address, to: Address, data: Hex): Promise<Hash> {
  const hash = await clients.wallet.sendTransaction({ account: from, to, data, chain: clients.pub.chain });
  await mined(clients, hash);
  return hash;
}

async function createRule(clients: ForkClients, plan: VerifiedPlan, owner: Address): Promise<{ hash: Hash; ruleId: bigint }> {
  const call = encodeCreateRule(plan);
  const hash = await send(clients, owner, call.to, call.data);
  const receipt = await clients.pub.getTransactionReceipt({ hash });
  const created = parseEventLogs({ abi: EXECUTOR_ABI, eventName: "RuleCreated", logs: receipt.logs })[0];
  if (created === undefined) throw new Error("createRule emitted no RuleCreated");
  return { hash, ruleId: created.args.ruleId };
}

async function pay(clients: ForkClients, actors: SmokeActors, amount: bigint): Promise<{ hash: Hash; logIndex: number }> {
  await setUsdcBalance(clients, actors.triggerToken, actors.payer, amount);
  const hash = await clients.wallet.writeContract({
    account: actors.payer, chain: clients.pub.chain, address: actors.triggerToken, abi: erc20Abi, functionName: "transfer", args: [actors.owner, amount],
  });
  const receipt = await mined(clients, hash);
  const transfer = parseEventLogs({ abi: erc20Abi, eventName: "Transfer", logs: receipt.logs }).find((log) => log.args.to === actors.owner);
  if (transfer === undefined) throw new Error("payment emitted no Transfer to the owner");
  return { hash, logIndex: transfer.logIndex };
}

export function eventTriggerKey(chainId: number, txHash: Hash, logIndex: number): Hex {
  return keccak256(encodeAbiParameters([{ type: "uint256" }, { type: "bytes32" }, { type: "uint256" }], [BigInt(chainId), txHash, BigInt(logIndex)]));
}

export async function runOnFork(clients: ForkClients, plan: VerifiedPlan, actors: SmokeActors, payment: bigint): Promise<ChainRun> {
  const approve = encodeApprove(plan);
  const approveTx = approve === null ? null : await send(clients, actors.owner, approve.to, approve.data);
  const created = await createRule(clients, plan, actors.owner);
  const recipient = plan.ruleInput.recipient;
  const before = await usdcBalance(clients, plan.ruleInput.actionToken, recipient);
  const paid = await pay(clients, actors, payment);
  const triggerKey = eventTriggerKey(actors.chainId, paid.hash, paid.logIndex);
  const callbackTx = await asImpersonated(clients, actors.callbackProxy, async () => {
    const hash = await clients.wallet.writeContract({
      account: actors.callbackProxy, chain: clients.pub.chain, address: plan.executor, abi: EXECUTOR_ABI,
      functionName: "onTrigger", args: [actors.engine, created.ruleId, payment, triggerKey],
    });
    await mined(clients, hash);
    return hash;
  });
  const receipt = await clients.pub.getTransactionReceipt({ hash: callbackTx });
  const events = parseEventLogs({ abi: EXECUTOR_ABI, logs: receipt.logs })
    .filter((log) => log.address.toLowerCase() === plan.executor.toLowerCase())
    .map((log) => ({ name: log.eventName, args: stringArgs(log.args) }));
  const after = await usdcBalance(clients, plan.ruleInput.actionToken, recipient);
  return {
    approveTx, createRuleTx: created.hash, ruleId: created.ruleId.toString(), paymentTx: paid.hash, paymentLogIndex: paid.logIndex,
    triggerKey, callbackTx, callbackEvents: events, recipientDelta: (after - before).toString(),
  };
}
