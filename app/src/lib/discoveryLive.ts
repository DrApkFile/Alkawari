import { parseAbi } from "viem";
import { ActionKind, TESTNET_REGISTRY, TriggerKind } from "@alkawari/core";
import { formatUnits } from "viem";
import { ACTION_CHAIN_IDS, currentDeploymentFor, deploymentFor, knownDeployments, type Deployment } from "./chains.ts";
import { publicClient } from "./clients.ts";
import { liveReadBackIo } from "./readback.ts";
import type { DiscoveryIo, WalletRule } from "./discovery.ts";

const COUNT_ABI = parseAbi(["function ruleCount() view returns (uint256)"]);

export function discoveryTargets(previous: boolean): Deployment[] {
  if (!previous) return ACTION_CHAIN_IDS.flatMap((chainId) => {
    const target = currentDeploymentFor(chainId);
    return target === null ? [] : [target];
  });
  return knownDeployments().flatMap((id) => ACTION_CHAIN_IDS.flatMap((chainId) => {
    const target = deploymentFor(id, chainId);
    return target === null ? [] : [target];
  }));
}

export const discoveryIo: DiscoveryIo = {
  count: (target) => publicClient(target.chainId).readContract({ address: target.executor, abi: COUNT_ABI, functionName: "ruleCount" }),
  read: (target, ruleId) => target.abi === "v3"
    ? liveReadBackIo.getRuleView(target.chainId, target.executor, ruleId)
    : liveReadBackIo.getRule(target.chainId, target.executor, ruleId),
  now: liveReadBackIo.latestTimestamp,
};

export function walletRuleLabel(row: WalletRule): string {
  const rule = row.rule;
  if (rule.triggerKind === TriggerKind.NFT_SENT) return "Watch NFT transfers";
  if (rule.triggerKind === TriggerKind.APPROVAL_GIVEN) return "Watch token approvals";
  if (rule.actionKind === ActionKind.NOTIFY) return "Record an alert";
  const token = TESTNET_REGISTRY.chains.find((chain) => chain.chainId === row.target.chainId)?.tokens.find((item) => item.address.toLowerCase() === rule.actionToken.toLowerCase());
  if (token === undefined) return `Rule ${row.ruleId.toString()}`;
  return rule.actionKind === ActionKind.SEND_PERCENT
    ? `Send ${formatUnits(BigInt(rule.percentBps), 2)}% of a payment`
    : `Send ${formatUnits(rule.amount, token.decimals)} ${token.symbol}`;
}
