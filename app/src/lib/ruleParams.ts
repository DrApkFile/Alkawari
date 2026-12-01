import { ACTION_CHAIN_IDS } from "./chains.ts";

const UINT = /^(0|[1-9]\d{0,76})$/;

export interface RuleParams {
  readonly chainId: number;
  readonly ruleId: bigint;
  readonly fromHint: bigint | null;
}

export function parseRuleParams(chainId: string, ruleId: string, from: string | string[] | undefined): RuleParams | null {
  const chain = UINT.test(chainId) ? Number(chainId) : null;
  if (chain === null || !ACTION_CHAIN_IDS.includes(chain) || !UINT.test(ruleId) || ruleId === "0") return null;
  return { chainId: chain, ruleId: BigInt(ruleId), fromHint: typeof from === "string" && UINT.test(from) ? BigInt(from) : null };
}
