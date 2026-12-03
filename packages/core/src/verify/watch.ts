import type { Address } from "viem";
import { TESTNET_LIMITS } from "../limits.ts";
import { ActionKind, TriggerKind } from "../onchain.ts";
import { chainByNetwork, tokenBySymbol, type ChainEntry, type TokenEntry } from "../registry.ts";
import type { Plan, WatchTrigger } from "../schema/plan.ts";
import { ZERO_ADDRESS } from "../solidity.ts";
import type { RecipientSource, VerifiedPlan } from "../types.ts";
import { parseBaseUnits } from "./amounts.ts";
import type { CheckedContext } from "./context.ts";
import { resolveContract } from "./contract.ts";
import { resolveLimits, type ResolvedLimits } from "./limits.ts";
import { pass, refuse, type Checked } from "./result.ts";

interface Watched {
  readonly kind: typeof TriggerKind.NFT_SENT | typeof TriggerKind.APPROVAL_GIVEN;
  readonly contract: Address;
  readonly source: RecipientSource;
  readonly token: TokenEntry | null;
  readonly minAmount: bigint;
}

function watchedNft(text: string, context: CheckedContext): Checked<Watched> {
  const contract = resolveContract(text, context);
  if (!contract.ok) return contract;
  return pass({ kind: TriggerKind.NFT_SENT, contract: contract.value.address, source: contract.value.source, token: null, minAmount: 0n });
}

function watchedApproval(trigger: Extract<WatchTrigger, { type: "approval_given" }>, chain: ChainEntry): Checked<Watched> {
  const token = tokenBySymbol(chain, trigger.token);
  if (token === undefined) return refuse("TOKEN_UNKNOWN", "trigger.token");
  let minAmount = 0n;
  if (trigger.minAmount !== null) {
    const parsed = parseBaseUnits(trigger.minAmount, token.decimals);
    if (parsed === null || parsed === 0n) return refuse("AMOUNT_INVALID", "trigger.minAmount");
    minAmount = parsed;
  }
  return pass({ kind: TriggerKind.APPROVAL_GIVEN, contract: token.address, source: { kind: "none" }, token, minAmount });
}

function toVerifiedPlan(chain: ChainEntry, watched: Watched, limits: ResolvedLimits, owner: Address): VerifiedPlan {
  return {
    environment: "testnet",
    owner,
    actionChainId: chain.chainId,
    executor: chain.executor,
    ruleInput: {
      triggerKind: watched.kind,
      triggerChainId: BigInt(chain.chainId),
      triggerToken: watched.contract,
      minAmount: watched.minAmount,
      everySeconds: 0n,
      actionKind: ActionKind.NOTIFY,
      actionToken: ZERO_ADDRESS,
      recipient: ZERO_ADDRESS,
      amount: 0n,
      percentBps: 0,
      perRun: limits.perRun,
      perDay: limits.perDay,
      expiresAt: limits.expiresAt,
      maxRuns: limits.maxRuns,
    },
    limitsSource: limits.source,
    recipientSource: { kind: "none" },
    contractSource: watched.source,
    approval: { token: ZERO_ADDRESS, amount: 0n, perDay: 0n, days: 0n },
    display: {
      triggerChainName: chain.name,
      triggerToken: watched.token === null ? null : { symbol: watched.token.symbol, decimals: watched.token.decimals },
      actionChainName: chain.name,
      actionToken: null,
    },
  };
}

export function verifyWatch(plan: Plan, trigger: WatchTrigger, context: CheckedContext): Checked<VerifiedPlan> {
  if (plan.action.type !== "notify") return refuse("ALERT_ONLY_TRIGGER", "action.type");
  const chain = chainByNetwork(context.registry, trigger.network);
  if (chain === undefined) return refuse("CHAIN_UNSUPPORTED", "trigger.network");
  const actionChain = chainByNetwork(context.registry, plan.action.network);
  if (actionChain === undefined) return refuse("CHAIN_UNSUPPORTED", "action.network");
  if (actionChain.chainId !== chain.chainId) return refuse("WATCH_CROSS_CHAIN", "trigger.network");
  const watched = trigger.type === "nft_sent" ? watchedNft(trigger.contract, context) : watchedApproval(trigger, chain);
  if (!watched.ok) return watched;
  const limits = resolveLimits(plan, 0, context.now, TESTNET_LIMITS);
  if (!limits.ok) return limits;
  if (context.registry.abi !== "v3") return refuse("WATCH_NOT_DEPLOYED", "trigger.type");
  return pass(toVerifiedPlan(chain, watched.value, limits.value, context.owner));
}
