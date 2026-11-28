import { encodeAbiParameters, erc20Abi, keccak256, parseEventLogs, type Address, type Hash, type Hex } from "viem";
import { encodeApprove, encodeCreateRule, TriggerKind, type ChainEntry, type VerifiedPlan } from "@alkawari/core";
import { asImpersonated, mined, type ForkClients } from "./forkClients.ts";
import { EXECUTOR_ABI, eventTriggerKey, type ExecutorEvent } from "./smokeChain.ts";
import { setUsdcBalance, usdcBalance } from "./usdc.ts";

export const OWNER_FUNDS = 10_000_000_000n;

export type SyntheticTrigger = { readonly kind: "payment"; readonly amount: bigint } | { readonly kind: "schedule" };

export interface ForkSide {
  readonly clients: ForkClients;
  readonly chain: ChainEntry;
}

export interface ForkActors {
  readonly payer: Address;
  readonly action: ForkSide;
  readonly trigger: ForkSide | null;
}

export interface CreatedRule {
  readonly ruleId: string;
  readonly triggerKind: number;
  readonly triggerChainId: string;
  readonly triggerContract: Address;
  readonly minAmount: string;
  readonly everySeconds: string;
  readonly firstRunAt: string;
  readonly expiresAt: string;
}

export interface PaymentTrigger {
  readonly kind: "payment";
  readonly chainId: number;
  readonly paymentTx: Hash;
  readonly logIndex: number;
  readonly amount: string;
}

export type FiredTrigger = PaymentTrigger | { readonly kind: "schedule"; readonly warpedTo: string };

export interface ForkRun {
  readonly actionChainId: number;
  readonly approveTx: Hash | null;
  readonly createRuleTx: Hash;
  readonly created: CreatedRule;
  readonly trigger: FiredTrigger;
  readonly triggerKey: Hex;
  readonly observedAmount: string;
  readonly callbackTx: Hash;
  readonly callbackEvents: readonly ExecutorEvent[];
  readonly recipientDelta: string;
}

async function send(clients: ForkClients, from: Address, to: Address, data: Hex): Promise<Hash> {
  return asImpersonated(clients, from, async () => {
    const hash = await clients.wallet.sendTransaction({ account: from, to, data, chain: clients.pub.chain });
    await mined(clients, hash);
    return hash;
  });
}

async function createRule(side: ForkSide, plan: VerifiedPlan): Promise<{ hash: Hash; created: CreatedRule }> {
  const call = encodeCreateRule(plan);
  const hash = await send(side.clients, plan.owner, call.to, call.data);
  const receipt = await side.clients.pub.getTransactionReceipt({ hash });
  const log = parseEventLogs({ abi: EXECUTOR_ABI, eventName: "RuleCreated", logs: receipt.logs })[0];
  if (log === undefined) throw new Error("createRule emitted no RuleCreated");
  const a = log.args;
  return {
    hash,
    created: {
      ruleId: a.ruleId.toString(), triggerKind: a.triggerKind, triggerChainId: a.triggerChainId.toString(), triggerContract: a.triggerContract,
      minAmount: a.minAmount.toString(), everySeconds: a.everySeconds.toString(), firstRunAt: a.firstRunAt.toString(), expiresAt: a.expiresAt.toString(),
    },
  };
}

async function pay(side: ForkSide, payer: Address, owner: Address, amount: bigint): Promise<PaymentTrigger> {
  const token = side.chain.tokens[0];
  if (token === undefined) throw new Error(`no token on chain ${side.chain.chainId}`);
  await setUsdcBalance(side.clients, token.address, payer, amount);
  const hash = await asImpersonated(side.clients, payer, async () =>
    side.clients.wallet.writeContract({ account: payer, chain: side.clients.pub.chain, address: token.address, abi: erc20Abi, functionName: "transfer", args: [owner, amount] }),
  );
  const receipt = await mined(side.clients, hash);
  const transfer = parseEventLogs({ abi: erc20Abi, eventName: "Transfer", logs: receipt.logs }).find((log) => log.args.to === owner);
  if (transfer === undefined) throw new Error("payment emitted no Transfer to the owner");
  return { kind: "payment", chainId: side.chain.chainId, paymentTx: hash, logIndex: transfer.logIndex, amount: amount.toString() };
}

export function scheduleTriggerKey(ruleId: bigint, scheduledRunAt: bigint): Hex {
  return keccak256(encodeAbiParameters([{ type: "string" }, { type: "uint256" }, { type: "uint256" }], ["cron", ruleId, scheduledRunAt]));
}

async function fire(actors: ForkActors, plan: VerifiedPlan, created: CreatedRule, synthetic: SyntheticTrigger): Promise<{ trigger: FiredTrigger; key: Hex; observed: bigint }> {
  if (plan.ruleInput.triggerKind === TriggerKind.SCHEDULE) {
    if (synthetic.kind !== "schedule") throw new Error("a schedule rule needs a schedule trigger");
    const at = BigInt(created.firstRunAt);
    await actors.action.clients.test.setNextBlockTimestamp({ timestamp: at });
    return { trigger: { kind: "schedule", warpedTo: at.toString() }, key: scheduleTriggerKey(BigInt(created.ruleId), at), observed: 0n };
  }
  if (synthetic.kind !== "payment") throw new Error("a token-received rule needs a payment trigger");
  const side = actors.trigger ?? actors.action;
  if (BigInt(side.chain.chainId) !== plan.ruleInput.triggerChainId) throw new Error(`trigger fork is chain ${side.chain.chainId}, the rule watches ${plan.ruleInput.triggerChainId}`);
  const paid = await pay(side, actors.payer, plan.owner, synthetic.amount);
  return { trigger: paid, key: eventTriggerKey(paid.chainId, paid.paymentTx, paid.logIndex), observed: synthetic.amount };
}

async function callback(side: ForkSide, plan: VerifiedPlan, ruleId: bigint, observed: bigint, key: Hex): Promise<{ hash: Hash; events: ExecutorEvent[] }> {
  const { clients, chain } = side;
  const hash = await asImpersonated(clients, chain.callbackProxy, async () => {
    const sent = await clients.wallet.writeContract({
      account: chain.callbackProxy, chain: clients.pub.chain, address: plan.executor, abi: EXECUTOR_ABI, functionName: "onTrigger", args: [chain.engine, ruleId, observed, key],
    });
    await mined(clients, sent);
    return sent;
  });
  const receipt = await clients.pub.getTransactionReceipt({ hash });
  const events = parseEventLogs({ abi: EXECUTOR_ABI, logs: receipt.logs })
    .filter((log) => log.address.toLowerCase() === plan.executor.toLowerCase())
    .map((log) => ({ name: log.eventName, args: Object.fromEntries(Object.entries(log.args).map(([key, value]) => [key, String(value)])) }));
  return { hash, events };
}

export async function runPlanOnForks(actors: ForkActors, plan: VerifiedPlan, synthetic: SyntheticTrigger): Promise<ForkRun> {
  const { action } = actors;
  if (action.chain.chainId !== plan.actionChainId) throw new Error(`action fork is chain ${action.chain.chainId}, the plan acts on ${plan.actionChainId}`);
  const approve = encodeApprove(plan);
  const approveTx = approve === null ? null : await send(action.clients, plan.owner, approve.to, approve.data);
  const actionToken = plan.ruleInput.actionToken;
  const funded = approve !== null;
  if (funded) await setUsdcBalance(action.clients, actionToken, plan.owner, OWNER_FUNDS);
  const made = await createRule(action, plan);
  const recipient = plan.ruleInput.recipient;
  const before = funded ? await usdcBalance(action.clients, actionToken, recipient) : 0n;
  const fired = await fire(actors, plan, made.created, synthetic);
  const done = await callback(action, plan, BigInt(made.created.ruleId), fired.observed, fired.key);
  const after = funded ? await usdcBalance(action.clients, actionToken, recipient) : 0n;
  return {
    actionChainId: action.chain.chainId, approveTx, createRuleTx: made.hash, created: made.created, trigger: fired.trigger, triggerKey: fired.key,
    observedAmount: fired.observed.toString(), callbackTx: done.hash, callbackEvents: done.events, recipientDelta: (after - before).toString(),
  };
}
