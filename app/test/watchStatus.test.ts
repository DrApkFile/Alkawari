import { describe, expect, it } from "vitest";
import { TESTNET_REGISTRY, TriggerKind } from "@alkawari/core";
import { decodeRuleLogs } from "../src/lib/status/events.ts";
import { amountTokens } from "../src/lib/status/amountTokens.ts";
import { mapStatus } from "../src/lib/status/mapStatus.ts";
import { ENGINE, EXECUTOR, KEY, makeLog, onTriggerPayload, onWatchPayload, OWNER, PROXY } from "./logs.ts";

const LASNA = 5318007;
const BASE = 84532;
const REF = { deployment: 3, chainId: BASE, executor: EXECUTOR, ruleId: 5n };
const OK = { ok: true, complete: true };
const USDC = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";
const SPENDER = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
const UNLIMITED = 2n ** 256n - 1n;

function createdWatch(triggerKind: number, triggerContract: string) {
  return makeLog(EXECUTOR, "RuleCreated", {
    ruleId: 5n, owner: OWNER, triggerKind, triggerChainId: 84532n, triggerContract, topic1: 0n, topic2: 0n, minAmount: 0n, everySeconds: 0n, firstRunAt: 0n, expiresAt: 1_798_000_000n,
  }, 10n);
}

function statusOf(logs: Parameters<typeof decodeRuleLogs>[0]) {
  const events = decodeRuleLogs(logs, BASE, REF, "executor");
  return mapStatus({ events, executorScan: OK, engineScan: OK, latestTimestamp: 1_795_830_000n }, LASNA, amountTokens(events, BASE, TESTNET_REGISTRY));
}

describe("watch events on the rule page", () => {
  it("an approval alert reads as a sentence in token units, counts as an alert, and says nothing moved", () => {
    const result = statusOf([
      createdWatch(TriggerKind.APPROVAL_GIVEN, USDC),
      makeLog(EXECUTOR, "Watched", { ruleId: 5n, triggerKey: KEY, counterparty: SPENDER, value: 2_500_000n, originTx: KEY }, 20n),
      makeLog(EXECUTOR, "Watched", { ruleId: 5n, triggerKey: KEY, counterparty: SPENDER, value: UNLIMITED, originTx: KEY }, 21n),
    ]);
    expect(result.counts.alerts).toBe(2);
    expect(result.executorTimeline.slice(-2).map((row) => row.title)).toEqual([
      `Alert: you approved ${SPENDER} to spend 2.5 USDC of your USDC`,
      `Alert: you approved ${SPENDER} to spend an unlimited amount of your USDC`,
    ]);
    expect(result.executorTimeline.at(-1)?.detail).toBe(`origin tx ${KEY}; nothing moved`);
  });

  it("an NFT alert names the token number and the receiver", () => {
    const result = statusOf([
      createdWatch(TriggerKind.NFT_SENT, PROXY),
      makeLog(EXECUTOR, "Watched", { ruleId: 5n, triggerKey: KEY, counterparty: SPENDER, value: 42n, originTx: KEY }, 20n),
    ]);
    expect(result.executorTimeline.at(-1)?.title).toBe(`Alert: NFT #42 left your wallet to ${SPENDER}`);
  });

  it("without the RuleCreated event the alert is shown raw, not guessed as a kind", () => {
    const result = statusOf([makeLog(EXECUTOR, "Watched", { ruleId: 5n, triggerKey: KEY, counterparty: SPENDER, value: 42n, originTx: KEY }, 20n)]);
    expect(result.executorTimeline.at(-1)?.title).toBe(`Alert from a watch rule whose kind was not read (counterparty ${SPENDER}, value 42)`);
  });

  it("a CallbackFailure whose payload calls onWatch for this rule counts as a failure; another rule's or target's does not", () => {
    const result = statusOf([
      createdWatch(TriggerKind.NFT_SENT, PROXY),
      makeLog(PROXY, "CallbackFailure", { target: EXECUTOR, payload: onWatchPayload(5n) }, 20n),
      makeLog(PROXY, "CallbackFailure", { target: EXECUTOR, payload: onWatchPayload(6n) }, 21n),
      makeLog(PROXY, "CallbackFailure", { target: ENGINE, payload: onWatchPayload(5n) }, 22n),
      makeLog(PROXY, "CallbackFailure", { target: EXECUTOR, payload: onTriggerPayload(5n) }, 23n),
    ]);
    expect(result.counts.failures).toBe(2);
  });
});
