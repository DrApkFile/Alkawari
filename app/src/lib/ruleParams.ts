import { ACTION_CHAIN_IDS, knownDeployments, LEGACY_DEPLOYMENT } from "./chains.ts";

const UINT = /^(0|[1-9]\d{0,76})$/;

export interface RuleParams {
  readonly deployment: number;
  readonly chainId: number;
  readonly ruleId: bigint;
  readonly fromHint: bigint | null;
}

function fromOf(from: string | string[] | undefined): bigint | null {
  return typeof from === "string" && UINT.test(from) ? BigInt(from) : null;
}

export function parseRuleParams(deployment: string, chainId: string, ruleId: string, from: string | string[] | undefined): RuleParams | null {
  const id = UINT.test(deployment) ? Number(deployment) : null;
  const chain = UINT.test(chainId) ? Number(chainId) : null;
  if (id === null || !knownDeployments().includes(id)) return null;
  if (chain === null || !ACTION_CHAIN_IDS.includes(chain) || !UINT.test(ruleId) || ruleId === "0") return null;
  return { deployment: id, chainId: chain, ruleId: BigInt(ruleId), fromHint: fromOf(from) };
}

export function ruleHref(deployment: number, chainId: number, ruleId: bigint | string, from: bigint | string | null, receipt = false): string {
  const query = from === null ? "" : `?from=${from.toString()}`;
  return `/rule/${deployment}/${chainId}/${ruleId.toString()}${receipt ? "/receipt" : ""}${query}`;
}

export function legacyRuleHref(chainId: string, ruleId: string, from: string | string[] | undefined, receipt: boolean): string {
  const hint = fromOf(from);
  return ruleHref(LEGACY_DEPLOYMENT, Number(chainId), ruleId, hint, receipt);
}
