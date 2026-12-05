import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { erc20Abi, getAddress, parseAbi } from "viem";
import { compareGoals, GOALS_ABI } from "@alkawari/core/goals";
import { z } from "zod";
import { checkGoalResponse, goalsCheckedSchema, goalsRequestSchema } from "../../../app/src/lib/goals/api.ts";
import { publicClient } from "../../../app/src/lib/clients.ts";
import { OUT, addresses, events, network, state, write } from "./context.ts";
import { chainAt, checkpoint, planAt } from "./schema.ts";
import { verifyLoops } from "./verify-loops.ts";
import { verifyCheckpoints } from "./verify-checkpoints.ts";

try {
  const baseline = checkpoint("baseline");
  for (const chain of baseline.chains) { assert.equal(chain.policy.version, 0n); for (const wallet of chain.wallets) if (wallet.role === "bill" || wallet.role === "savings") assert.equal(wallet.usdc, 0n); }
  const base = planAt("first", "base"); assert.equal(base.plan.completed, true); assert.equal(base.plan.cancelled, true); assert.equal(base.plan.totalPaid, 10_000n); assert.equal(base.items[0]?.totalPaid, 10_000n);
  const first = planAt("first", "priority"); assert.deepEqual(first.items.map((item) => item.totalPaid), [10_000n, 10_000n]);
  const target = planAt("target", "priority"); assert.deepEqual(target.items.map((item) => item.totalPaid), [10_000n, 15_000n]); assert.equal(target.plan.totalPaid, 25_000n);
  assert.equal(chainAt("shared-created").policy.spentInDay, 25_000n); assert.equal(planAt("shared-created", "shared").plan.totalPaid, 0n);
  const capped = chainAt("cap"); assert.equal(capped.policy.spentInDay, 30_000n); assert.equal(planAt("cap", "shared").plan.totalPaid, 5_000n);
  const sum = capped.plans.reduce((total, plan) => total + plan.plan.totalPaid, 0n); assert.equal(sum, capped.policy.perDay);
  const money = (label: string) => chainAt(label).wallets.map((wallet) => ({ role: wallet.role, balance: wallet.usdc }));
  assert.deepEqual(money("refused"), money("cap")); assert.equal(chainAt("refused").policy.spentInDay, 30_000n);
  assert.equal(planAt("cancel", "priority").plan.cancelled, true); assert.equal(chainAt("cancel").policy.spentInDay, 30_000n);
  const policy = chainAt("policy").policy; assert.equal(policy.version, 2n); assert.equal(policy.spentInDay, 30_000n); assert.equal(policy.perDay, 50_000n); assert.equal(policy.protectedBalance, 70_000n);
  assert.deepEqual(money("floor"), money("policy")); assert.equal(chainAt("floor").policy.spentInDay, 30_000n);
  const owner = chainAt("floor").wallets.find((wallet) => wallet.role === "owner"); assert.ok(owner); assert.equal(owner.usdc, policy.protectedBalance);
  const loops = await verifyLoops();
  const finals = checkpoint("final");
  const immutableReviews = [];
  for (const [stage, reference] of Object.entries(state().plans)) {
    const raw: unknown = JSON.parse(readFileSync(`${OUT}/review-${stage}.json`, "utf8"));
    const wire = z.strictObject({ request: goalsRequestSchema, response: goalsCheckedSchema, independentlyVerified: z.literal(true) }).parse(raw);
    const review = checkGoalResponse(wire.request, wire.response); assert.ok(review);
    const { client, target: deployment } = network(reference.chainId);
    const plan = await client.readContract({ address: deployment.executor, abi: GOALS_ABI, functionName: "getPlan", args: [BigInt(reference.id)] });
    const items = await client.readContract({ address: deployment.executor, abi: GOALS_ABI, functionName: "getItems", args: [BigInt(reference.id)] });
    assert.equal(plan.cancelled, true); assert.deepEqual(compareGoals(review.checked, plan, items), []);
    assert.ok(events().some((event) => event.chainId === 5318007 && event.eventName === "RuleUnregistered" && event.args["chainId"] === reference.chainId.toString() && event.args["ruleId"] === reference.id));
    for (const item of items) if (item.intervalSeconds === 0n) assert.ok(item.totalPaid <= item.target);
    immutableReviews.push({ stage, chainId: reference.chainId, id: reference.id, hash: reference.hash, summaryHash: plan.terms.summaryHash, matches: true, cancelled: plan.cancelled, completed: plan.completed });
  }
  for (const chain of finals.chains) {
    assert.equal(chain.allowance, 0n); for (const item of chain.plans) assert.equal(item.plan.cancelled, true);
    const before = baseline.chains.find((entry) => entry.chainId === chain.chainId); assert.ok(before);
    assert.equal(chain.wallets.reduce((sum, wallet) => sum + wallet.usdc, 0n), before.wallets.reduce((sum, wallet) => sum + wallet.usdc, 0n));
  }
  const deployer = getAddress("0x2B40C3271B664f096D888569577dA82bFF6Cf234");
  const budgets = [];
  for (const chainId of [84532, 1301, 5318007]) {
    const balance = await publicClient(chainId).getBalance({ address: deployer });
    const minimum = chainId === 5318007 ? 200_000_000_000_000_000n : 2_000_000_000_000_000n; assert.ok(balance >= minimum);
    const usdc = chainId === 5318007 ? null : await network(chainId).client.readContract({ address: network(chainId).target.token, abi: erc20Abi, functionName: "balanceOf", args: [deployer] });
    if (usdc !== null) assert.ok(usdc >= 1_000_000n);
    budgets.push({ chainId, nativeBalance: balance, minimumNativeReserve: minimum, usdc, minimumUsdcReserve: usdc === null ? null : 1_000_000n });
  }
  for (const chain of finals.chains) {
    const active = await publicClient(chain.chainId).readContract({ address: network(chain.chainId).target.executor, abi: parseAbi(["function activePlansByOwner(address) view returns (uint256)"]), functionName: "activePlansByOwner", args: [addresses.owner] }); assert.equal(active, 0n);
    assert.equal(await publicClient(chain.chainId).readContract({ address: network(chain.chainId).target.token, abi: erc20Abi, functionName: "allowance", args: [addresses.owner, network(chain.chainId).target.executor] }), 0n);
  }
  const historicalCheckpoints = await verifyCheckpoints();
  const report = { classification: "controlled wallets, real public testnet transactions; independently reread origin receipts, reaction inputs, callback receipts, historical checkpoints, current chain state and stored summaries", checkedAt: new Date().toISOString(), sourceCommit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(), operatorToolingWasUncommittedDuringCapture: true, passed: true, cases: { billsFirst: true, finalPartialTarget: true, baseTargetAutoCompleted: true, sharedDailyCapAcrossPlans: true, createCancelAndPolicyEditPreserveChargedSpend: true, namedCapRefusals: true, protectedBalanceRefusal: true, approvalsRevoked: true, subscriptionsClosed: true }, loops, immutableReviews, budgets, historicalCheckpoints, limitations: ["One controlled owner and controlled recipients; not organic user demand or a general security proof", "No live bill-period rollover, schedule proof, failure rollback or hostile-token proof in this run", "Goals Telegram delivery remains unimplemented", "Earlier planner refusals, RPC failures and automation failures remain in the evidence", "Unused proof-wallet and recipient funds remain in wallets whose keys are stored outside the repository"] };
  write("report", report); console.log(JSON.stringify({ passed: true, loops: loops.length, cases: report.cases }));
} catch (error) { write(`verification-failed-${Date.now().toString()}`, { passed: false, name: error instanceof Error ? error.name : "Unknown failure", message: error instanceof Error ? error.message.split("\n")[0] : "Unknown failure" }); throw error; }
