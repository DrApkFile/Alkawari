import { isAddressEqual, type Address } from "viem";
import type { ChainRule } from "@alkawari/core";
import type { Deployment } from "./chains.ts";

export const DISCOVERY_PAGE_SIZE = 20;
export const DISCOVERY_CONCURRENCY = 4;

export interface DiscoveryIo {
  readonly count: (target: Deployment) => Promise<bigint>;
  readonly read: (target: Deployment, ruleId: bigint) => Promise<ChainRule>;
  readonly now: (chainId: number) => Promise<bigint>;
}

export interface WalletRule {
  readonly target: Deployment;
  readonly ruleId: bigint;
  readonly rule: ChainRule;
  readonly chainNow: bigint;
}

export interface DiscoveryCursor {
  readonly target: Deployment;
  readonly next: bigint | null;
  readonly chainNow: bigint | null;
  readonly error: string | null;
}

export interface DiscoveryState {
  readonly owner: Address;
  readonly cursors: readonly DiscoveryCursor[];
  readonly rules: readonly WalletRule[];
}

export function initialDiscovery(owner: Address, targets: readonly Deployment[]): DiscoveryState {
  return { owner, cursors: targets.map((target) => ({ target, next: null, chainNow: null, error: null })), rules: [] };
}

async function advance(io: DiscoveryIo, owner: Address, cursor: DiscoveryCursor) {
  const found: WalletRule[] = [];
  let next = cursor.next;
  let chainNow = cursor.chainNow;
  try {
    chainNow = await io.now(cursor.target.chainId);
    if (next === null) next = await io.count(cursor.target);
    if (next < 0n) throw new Error("The executor returned an invalid rule count.");
    let read = 0;
    while (next > 0n && read < DISCOVERY_PAGE_SIZE) {
      const ids: bigint[] = [];
      for (let offset = 0; offset < DISCOVERY_CONCURRENCY && read + offset < DISCOVERY_PAGE_SIZE && next - BigInt(offset) > 0n; offset += 1) ids.push(next - BigInt(offset));
      const results = await Promise.allSettled(ids.map((id) => io.read(cursor.target, id)));
      for (const [index, result] of results.entries()) {
        const id = ids[index];
        if (id === undefined) throw new Error("A rule read has no matching identifier.");
        if (result.status === "rejected") throw new Error("Could not read every promise. Retry continues at the unread rule.");
        if (isAddressEqual(result.value.owner, owner)) found.push({ target: cursor.target, ruleId: id, rule: result.value, chainNow });
        next = id - 1n;
        read += 1;
      }
    }
    return { cursor: { ...cursor, next, chainNow, error: null }, found };
  } catch {
    return { cursor: { ...cursor, next, chainNow, error: "Could not finish reading this network. Retry continues from the unread promises." }, found };
  }
}

export function walletRuleKey(row: Pick<WalletRule, "target" | "ruleId">): string {
  return `${row.target.deployment}:${row.target.chainId}:${row.ruleId.toString()}`;
}

export async function discoverNext(io: DiscoveryIo, state: DiscoveryState): Promise<DiscoveryState> {
  const cursors: DiscoveryCursor[] = [];
  const rules = new Map(state.rules.map((rule) => [walletRuleKey(rule), rule]));
  for (const cursor of state.cursors) {
    if (cursor.next === 0n) {
      cursors.push(cursor);
      continue;
    }
    const result = await advance(io, state.owner, cursor);
    cursors.push(result.cursor);
    for (const rule of result.found) rules.set(walletRuleKey(rule), rule);
  }
  return { ...state, cursors, rules: [...rules.values()] };
}

export function discoveryComplete(state: DiscoveryState): boolean {
  return state.cursors.every((cursor) => cursor.next === 0n && cursor.error === null);
}
