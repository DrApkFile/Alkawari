import { erc20Abi, parseAbi, zeroAddress, type Address } from "viem";
import { ActionKind, TESTNET_REGISTRY, type TokenEntry } from "@alkawari/core";
import { LASNA_CHAIN_ID, type Deployment } from "./chains.ts";
import { publicClient } from "./clients.ts";
import { readRuleSnapshot, type RuleSnapshot } from "./ruleSnapshot.ts";
import type { MoneyState } from "./ruleHealth.ts";

const PROVIDER = parseAbi(["function _SERVICE_PROVIDER() view returns (address)"]);
const LEDGER = parseAbi(["function reserves(address) view returns (uint256)", "function debt(address) view returns (uint256)"]);

export interface FeeCredit {
  readonly chainId: number;
  readonly beneficiary: Address;
  readonly provider: Address | null;
  readonly balance: bigint | null;
  readonly reserves: bigint | null;
  readonly debt: bigint | null;
}

export interface RuleHealthRead {
  readonly snapshot: RuleSnapshot;
  readonly token: TokenEntry | null;
  readonly money: MoneyState;
  readonly fees: readonly FeeCredit[];
}

function value<T>(result: PromiseSettledResult<T>): T | null {
  return result.status === "fulfilled" ? result.value : null;
}

export async function readFeeCredit(chainId: number, beneficiary: Address): Promise<FeeCredit> {
  const client = publicClient(chainId);
  const initial = await Promise.allSettled([
    client.readContract({ address: beneficiary, abi: PROVIDER, functionName: "_SERVICE_PROVIDER" }),
    client.getBalance({ address: beneficiary }),
  ]);
  const provider = value(initial[0]);
  const balance = value(initial[1]);
  if (provider === null || provider === zeroAddress) return { chainId, beneficiary, provider: null, balance, reserves: null, debt: null };
  const result = await Promise.allSettled([
    client.readContract({ address: provider, abi: LEDGER, functionName: "reserves", args: [beneficiary] }),
    client.readContract({ address: provider, abi: LEDGER, functionName: "debt", args: [beneficiary] }),
  ]);
  return { chainId, beneficiary, provider, balance, reserves: value(result[0]), debt: value(result[1]) };
}

export async function readRuleHealth(target: Deployment, ruleId: bigint): Promise<RuleHealthRead> {
  const snapshot = await readRuleSnapshot({ ...target, ruleId }, target.abi);
  if (snapshot.rule.owner === zeroAddress) throw new Error("The executor does not show this rule yet.");
  const token = TESTNET_REGISTRY.chains.find((chain) => chain.chainId === target.chainId)?.tokens.find((item) => item.address.toLowerCase() === snapshot.rule.actionToken.toLowerCase()) ?? null;
  let money: MoneyState = { balance: null, allowance: null };
  if (snapshot.rule.actionKind !== ActionKind.NOTIFY && token !== null) {
    const client = publicClient(target.chainId);
    const funds = await Promise.allSettled([
      client.readContract({ address: token.address, abi: erc20Abi, functionName: "balanceOf", args: [snapshot.rule.owner], blockNumber: snapshot.blockNumber }),
      client.readContract({ address: token.address, abi: erc20Abi, functionName: "allowance", args: [snapshot.rule.owner, target.executor], blockNumber: snapshot.blockNumber }),
    ]);
    money = { balance: value(funds[0]), allowance: value(funds[1]) };
  }
  const credit = [];
  credit.push(await readFeeCredit(target.chainId, target.executor));
  credit.push(await readFeeCredit(LASNA_CHAIN_ID, target.engine));
  return { snapshot, token, money, fees: credit };
}
