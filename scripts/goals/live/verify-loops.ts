import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decodeAbiParameters, encodeAbiParameters, erc20Abi, isAddressEqual, keccak256, parseAbi, parseEventLogs } from "viem";
import { goalReasonName } from "@alkawari/core/goals";
import { z } from "zod";
import { ENGINE_EVENTS_ABI } from "../../../app/src/lib/abi.ts";
import { publicClient } from "../../../app/src/lib/clients.ts";
import { REACTIVE_SYSTEM_ADDRESS } from "../../../app/src/lib/chains.ts";
import { OUT, addresses, events, network, state } from "./context.ts";
import { hex, uint } from "./schema.ts";

const reactAbi = parseAbi(["function react((uint256 chainId,address contractAddress,uint256 topic0,uint256 topic1,uint256 topic2,uint256 topic3,bytes data,uint256 blockNumber,uint256 opCode,uint256 blockHash,uint256 txHash,uint256 logIndex) log_)"]);
const originSchema = z.strictObject({ hash: hex, blockNumber: uint, logIndex: z.number().int(), triggerKey: hex, from: z.string(), to: z.string(), amount: uint });
const resultAbi = parseAbi(["event RuleExecuted(uint256 indexed ruleId,bytes32 indexed triggerKey,uint256 amount)", "event GoalRunRefused(uint256 indexed planId,bytes32 indexed triggerKey,uint8 reason)"]);
export async function verifyLoops() {
  const evidence = events();
  const recorded = state();
  const rows = [];
  for (const index of [1, 2, 3, 4, 5]) {
    const origin = originSchema.parse(JSON.parse(readFileSync(`${OUT}/origin-${index}.json`, "utf8")));
    const { client, target } = network(84532);
    const receipt = await client.getTransactionReceipt({ hash: origin.hash });
    assert.equal(receipt.status, "success");
    assert.equal(receipt.blockNumber, origin.blockNumber);
    const transfer = parseEventLogs({ abi: erc20Abi, eventName: "Transfer", logs: receipt.logs, strict: true }).find((event) => isAddressEqual(event.address, target.token) && event.logIndex === origin.logIndex && event.args.from === addresses.funder && event.args.to === addresses.owner && event.args.value === 20_000n);
    assert.ok(transfer);
    const key = keccak256(encodeAbiParameters([{ type: "uint256" }, { type: "uint256" }, { type: "uint256" }], [84532n, BigInt(origin.hash), BigInt(origin.logIndex)]));
    assert.equal(key, origin.triggerKey);
    const stages = index === 1 ? ["base", "priority"] : index === 2 ? ["priority"] : index === 5 ? ["shared"] : ["priority", "shared"];
    for (const stage of stages) {
      const plan = recorded.plans[stage]; assert.ok(plan);
      const action = network(plan.chainId);
      const forwarded = evidence.find((event) => event.chainId === 5318007 && event.eventName === "TriggerForwarded" && event.args["chainId"] === plan.chainId.toString() && event.args["ruleId"] === plan.id && event.args["triggerKey"] === key);
      const outcome = evidence.find((event) => event.chainId === plan.chainId && (event.eventName === "RuleExecuted" || event.eventName === "GoalRunRefused") && (event.args["ruleId"] === plan.id || event.args["planId"] === plan.id) && event.args["triggerKey"] === key);
      assert.ok(forwarded); assert.ok(outcome);
      const reactive = publicClient(5318007);
      const reaction = await reactive.getTransaction({ hash: forwarded.hash });
      assert.ok(reaction.to !== null && isAddressEqual(reaction.to, REACTIVE_SYSTEM_ADDRESS));
      const parameters = [{ type: "address" }, reactAbi[0].inputs[0]] as const;
      const payload = `0x${reaction.input.slice(10)}` as const;
      const [engineAddress, log] = decodeAbiParameters(parameters, payload);
      assert.ok(isAddressEqual(engineAddress, action.target.engine));
      assert.equal(encodeAbiParameters(parameters, [engineAddress, log]), payload);
      assert.equal(log.chainId, 84532n); assert.equal(log.txHash, BigInt(origin.hash)); assert.equal(log.blockNumber, origin.blockNumber); assert.equal(log.logIndex, BigInt(origin.logIndex));
      assert.equal(log.topic1, BigInt(addresses.funder)); assert.equal(log.topic2, BigInt(addresses.owner));
      assert.ok(isAddressEqual(log.contractAddress, target.token));
      assert.equal(decodeAbiParameters([{ type: "uint256" }], log.data)[0], 20_000n);
      const engineReceipt = await reactive.getTransactionReceipt({ hash: forwarded.hash });
      assert.equal(engineReceipt.status, "success");
      const engineEvent = parseEventLogs({ abi: ENGINE_EVENTS_ABI, eventName: "TriggerForwarded", logs: engineReceipt.logs, strict: true }).find((event) => isAddressEqual(event.address, action.target.engine) && event.args.chainId === BigInt(plan.chainId) && isAddressEqual(event.args.executor, action.target.executor) && event.args.ruleId === BigInt(plan.id) && event.args.triggerKey === key && event.args.observedAmount === 20_000n);
      assert.ok(engineEvent);
      const callback = await action.client.getTransactionReceipt({ hash: outcome.hash });
      assert.equal(callback.status, "success");
      assert.ok(callback.to !== null && isAddressEqual(callback.to, action.target.callbackProxy));
      const result = parseEventLogs({ abi: resultAbi, logs: callback.logs, strict: true }).find((event) => isAddressEqual(event.address, action.target.executor) && event.args.triggerKey === key && ("ruleId" in event.args ? event.args.ruleId === BigInt(plan.id) : event.args.planId === BigInt(plan.id)));
      assert.ok(result);
      const expectedAmount = index === 1 ? stage === "base" ? 10_000n : 20_000n : index === 2 || index === 3 && stage === "shared" ? 5_000n : null;
      if (expectedAmount !== null) { assert.equal(result.eventName, "RuleExecuted"); assert.ok("amount" in result.args); assert.equal(result.args.amount, expectedAmount); }
      else { assert.equal(result.eventName, "GoalRunRefused"); assert.ok("reason" in result.args); assert.equal(goalReasonName(result.args.reason), index === 5 ? "PROTECTED_BALANCE" : "WALLET_DAILY_CAP"); }
      rows.push({ index, stage, actionChain: plan.chainId, planId: plan.id, origin: origin.hash, reaction: forwarded.hash, callback: outcome.hash, triggerKey: key, outcome: result.eventName, amount: "amount" in result.args ? result.args.amount : null, reason: "reason" in result.args ? goalReasonName(result.args.reason) : null, originBlock: receipt.blockNumber, reactionBlock: engineReceipt.blockNumber, callbackBlock: callback.blockNumber });
    }
  }
  return rows;
}
