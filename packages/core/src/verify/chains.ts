import type { Plan } from "../schema/plan.ts";
import { chainByNetwork, tokenBySymbol, type ChainEntry, type Registry, type TokenEntry, type TriggerPairing } from "../registry.ts";
import { pass, refuse, type Checked } from "./result.ts";

export interface ResolvedChains {
  readonly actionChain: ChainEntry;
  readonly actionToken: TokenEntry | null;
  readonly trigger: { readonly chain: ChainEntry; readonly token: TokenEntry; readonly pairing: TriggerPairing } | null;
}

function resolveActionToken(plan: Plan, actionChain: ChainEntry): Checked<TokenEntry | null> {
  if (plan.action.type === "notify") return pass(null);
  const token = tokenBySymbol(actionChain, plan.action.token);
  return token === undefined ? refuse("TOKEN_UNKNOWN", "action.token") : pass(token);
}

function resolveTrigger(plan: Plan, registry: Registry, actionChain: ChainEntry): Checked<ResolvedChains["trigger"]> {
  if (plan.trigger.type !== "token_received") return pass(null);
  const chain = chainByNetwork(registry, plan.trigger.network);
  if (chain === undefined) return refuse("CHAIN_UNSUPPORTED", "trigger.network");
  const token = tokenBySymbol(chain, plan.trigger.token);
  if (token === undefined) return refuse("TOKEN_UNKNOWN", "trigger.token");
  const pairing = actionChain.triggerPairings.find(
    (candidate) => candidate.triggerChainId === chain.chainId && candidate.triggerToken === token.address,
  );
  if (pairing === undefined) return refuse("TOKEN_NOT_ALLOWED", "trigger.token");
  const paired = actionChain.tokens.find((candidate) => candidate.address === pairing.actionToken);
  if (paired === undefined) return refuse("TOKEN_NOT_ALLOWED", "trigger.token");
  if (paired.decimals !== token.decimals) return refuse("DECIMALS_MISMATCH", "trigger.token");
  return pass({ chain, token, pairing });
}

export function resolveChains(plan: Plan, registry: Registry): Checked<ResolvedChains> {
  const actionChain = chainByNetwork(registry, plan.action.network);
  if (actionChain === undefined) return refuse("CHAIN_UNSUPPORTED", "action.network");
  const trigger = resolveTrigger(plan, registry, actionChain);
  if (!trigger.ok) return trigger;
  const actionToken = resolveActionToken(plan, actionChain);
  if (!actionToken.ok) return actionToken;
  return pass({ actionChain, actionToken: actionToken.value, trigger: trigger.value });
}
