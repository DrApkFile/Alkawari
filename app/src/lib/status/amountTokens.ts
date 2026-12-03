import { isAddressEqual } from "viem";
import type { Registry, TokenEntry } from "@alkawari/core";
import type { AmountToken } from "../format.ts";
import type { RuleEvent } from "./events.ts";
import type { AmountTokens } from "./mapStatus.ts";

function only(tokens: readonly TokenEntry[] | undefined): AmountToken | null {
  const [first, ...rest] = tokens ?? [];
  return first === undefined || rest.length > 0 ? null : { symbol: first.symbol, decimals: first.decimals };
}

export function amountTokens(events: readonly RuleEvent[], actionChainId: number, registry: Registry): AmountTokens {
  const action = only(registry.chains.find((chain) => chain.chainId === actionChainId)?.tokens);
  const created = events.find((event) => event.name === "RuleCreated");
  if (created?.name !== "RuleCreated") return { trigger: null, action, triggerKind: null };
  const triggerChain = registry.chains.find((chain) => BigInt(chain.chainId) === created.triggerChainId);
  const trigger = triggerChain?.tokens.find((token) => isAddressEqual(token.address, created.triggerContract));
  return { trigger: trigger === undefined ? null : { symbol: trigger.symbol, decimals: trigger.decimals }, action, triggerKind: created.triggerKind };
}
