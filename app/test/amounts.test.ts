import { describe, expect, it } from "vitest";
import { TESTNET_REGISTRY } from "@alkawari/core";
import { decodeRuleLogs } from "../src/lib/status/events.ts";
import { amountTokens } from "../src/lib/status/amountTokens.ts";
import { mapStatus } from "../src/lib/status/mapStatus.ts";
import { ETH, LREACT, shownAmount, tokenAmount } from "../src/lib/format.ts";
import { ENGINE, EXECUTOR, KEY, makeLog, OWNER } from "./logs.ts";

const BASE = 84532;
const LASNA = 5318007;
const BASE_USDC = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";
const REF = { deployment: 2, chainId: BASE, executor: EXECUTOR, ruleId: 3n };
const OK = { ok: true, complete: true };

function createdWith(triggerContract: string) {
  return makeLog(EXECUTOR, "RuleCreated", {
    ruleId: 3n, owner: OWNER, triggerKind: 1, triggerChainId: 84532n, triggerContract, topic1: 0n, topic2: 0n, minAmount: 0n, everySeconds: 0n, firstRunAt: 0n, expiresAt: 1_798_000_000n,
  }, 10n);
}

describe("amounts in token units, as the summary shows them", () => {
  it("formats base units with the token's decimals and keeps the base units only as raw detail", () => {
    expect(shownAmount(1_000_000n, { symbol: "USDC", decimals: 6 })).toEqual({ text: "1 USDC", raw: "1000000 base units" });
    expect(shownAmount(1_500_000_000n, { symbol: "USDC", decimals: 6 })).toEqual({ text: "1,500 USDC", raw: "1500000000 base units" });
    expect(tokenAmount("20000000", 6, "USDC")).toBe("20 USDC");
  });

  it("formats ETH and lREACT with 18 decimals", () => {
    expect(shownAmount(94_725_266_800_000n, ETH).text).toBe("0.0000947252668 ETH");
    expect(shownAmount(118_854_300_000_000_000n, LREACT).text).toBe("0.1188543 lREACT");
  });

  it("does not invent a token when it cannot tell which one: says so and keeps the raw value", () => {
    expect(shownAmount(5n, null)).toEqual({ text: "an amount in a token Alkawari does not list", raw: "5 base units" });
  });

  it("the rule timeline says 'sent 1 USDC', not base units, for an executed Base Sepolia USDC rule", () => {
    const events = [
      ...decodeRuleLogs([createdWith(BASE_USDC), makeLog(EXECUTOR, "RuleExecuted", { ruleId: 3n, triggerKey: KEY, amount: 1_000_000n }, 20n)], BASE, REF, "executor"),
      ...decodeRuleLogs([makeLog(ENGINE, "TriggerForwarded", { chainId: 84532n, executor: EXECUTOR, ruleId: 3n, triggerKey: KEY, observedAmount: 500_000n }, 6n)], LASNA, REF, "engine"),
    ];
    const tokens = amountTokens(events, BASE, TESTNET_REGISTRY);
    expect(tokens).toEqual({ trigger: { symbol: "USDC", decimals: 6 }, action: { symbol: "USDC", decimals: 6 }, triggerKind: 1 });
    const status = mapStatus({ events, executorScan: OK, engineScan: OK, latestTimestamp: 1_795_830_000n }, LASNA, tokens);
    const executed = status.executorTimeline.find((row) => row.title.startsWith("Executed"));
    expect(executed).toMatchObject({ detail: "sent 1 USDC", raw: "1000000 base units" });
    expect(status.engineTimeline[0]).toMatchObject({ detail: "observed 0.5 USDC", raw: "500000 base units" });
    expect(JSON.stringify([...status.executorTimeline, ...status.engineTimeline].map((row) => row.detail))).not.toContain("base units");
  });

  it("an unknown trigger contract leaves the observed amount unlabelled rather than guessed", () => {
    const events = decodeRuleLogs([createdWith(EXECUTOR)], BASE, REF, "executor");
    expect(amountTokens(events, BASE, TESTNET_REGISTRY).trigger).toBeNull();
  });
});
