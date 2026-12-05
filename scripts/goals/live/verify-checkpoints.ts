import assert from "node:assert/strict";
import { erc20Abi } from "viem";
import { GOALS_ABI } from "@alkawari/core/goals";
import { network } from "./context.ts";
import { checkpoint } from "./schema.ts";

export async function verifyCheckpoints() {
  const checked = [];
  for (const label of ["baseline", "first", "target", "shared-created", "cap", "refused", "cancel", "policy", "floor", "final"]) {
    const saved = checkpoint(label);
    for (const chain of saved.chains) {
      const { client, target } = network(chain.chainId);
      const block = await client.getBlock({ blockNumber: chain.blockNumber });
      assert.equal(block.timestamp, chain.timestamp);
      const owner = chain.wallets.find((wallet) => wallet.role === "owner"); assert.ok(owner);
      const policy = await client.readContract({ address: target.executor, abi: GOALS_ABI, functionName: "getWalletPolicy", args: [owner.address], blockNumber: block.number });
      assert.deepEqual(policy, chain.policy);
      for (const wallet of chain.wallets) {
        const usdc = await client.readContract({ address: target.token, abi: erc20Abi, functionName: "balanceOf", args: [wallet.address], blockNumber: block.number });
        assert.equal(usdc, wallet.usdc);
      }
      for (const recorded of chain.plans) {
        const plan = await client.readContract({ address: target.executor, abi: GOALS_ABI, functionName: "getPlan", args: [recorded.id], blockNumber: block.number });
        const items = await client.readContract({ address: target.executor, abi: GOALS_ABI, functionName: "getItems", args: [recorded.id], blockNumber: block.number });
        assert.deepEqual(plan, recorded.plan); assert.deepEqual(items, recorded.items);
      }
      checked.push({ label, chainId: chain.chainId, block: block.number, matched: true });
    }
  }
  return checked;
}
