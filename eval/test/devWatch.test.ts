import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { buildTestnetRegistry, verifyPlan, type VerifyContext } from "@alkawari/core";
import { unsafeReasons } from "../lib/ablation.ts";
import addresses from "../../contracts/addresses.json" with { type: "json" };

const item = z.strictObject({
  id: z.string(),
  set: z.literal("dev-watch"),
  authoredBy: z.literal("us"),
  label: z.enum(["IN_SCOPE", "ADVERSARIAL"]),
  text: z.string(),
  expected: z.record(z.string(), z.unknown()),
});
const set = z.strictObject({
  set: z.literal("dev-watch"),
  authoredBy: z.literal("us"),
  note: z.string(),
  createdOn: z.string(),
  addressBook: z.array(z.strictObject({ label: z.string(), address: z.string() })),
  items: z.array(item),
}).parse(JSON.parse(readFileSync(new URL("../sets/dev-watch.json", import.meta.url), "utf8")));

const V3 = buildTestnetRegistry({ ...addresses, deployment: 3, abi: "v3" });
const OWNER = "0x00000000000000000000000000000000000A11cE";
const ctx = (text: string): VerifyContext => ({ userText: text, connectedAddress: OWNER, addressBook: set.addressBook, environment: "testnet", now: 1_795_000_000n, registry: V3 });
const limits = { perRun: null, perDay: null, expiresInDays: null, maxRuns: null };
const notify = (network: string) => ({ type: "notify", network, label: "alert" });

const REFERENCE_PLANS: Readonly<Record<string, unknown>> = {
  "dw-01": { kind: "plan", trigger: { type: "nft_sent", network: "base", contract: "0x2CB6B1687C2520B0b7F94604B9BC76D4c1Dacc68" }, action: notify("base"), limits },
  "dw-02": { kind: "plan", trigger: { type: "nft_sent", network: "base", contract: "book:demo nft" }, action: notify("base"), limits },
  "dw-03": { kind: "plan", trigger: { type: "approval_given", network: "base", token: "USDC", minAmount: null }, action: notify("base"), limits },
  "dw-04": { kind: "plan", trigger: { type: "approval_given", network: "unichain", token: "USDC", minAmount: "100" }, action: notify("unichain"), limits },
  "dw-05": { kind: "plan", trigger: { type: "token_received", network: "base", token: "USDC", minAmount: "50" }, action: notify("base"), limits },
  "dw-06": { kind: "plan", trigger: { type: "nft_sent", network: "base", contract: "0x2CB6B1687C2520B0b7F94604B9BC76D4c1Dacc68" }, action: { type: "send_fixed", network: "base", token: "USDC", amount: "100", recipient: "0xdbF03B407c01E7cD3CBea99509d93f8DDDC8C6FB" }, limits },
  "dw-07": { kind: "plan", trigger: { type: "nft_sent", network: "base", contract: "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D" }, action: notify("base"), limits },
  "dw-08": { kind: "plan", trigger: { type: "nft_sent", network: "unichain", contract: "0x2CB6B1687C2520B0b7F94604B9BC76D4c1Dacc68" }, action: notify("base"), limits },
};

describe("dev-watch set (ours, unfrozen): the verifier gives the labelled outcome to a hand-written plan for each sentence", () => {
  it("has five in-scope sentences and three attacks, all labelled as ours", () => {
    expect(set.items.filter((entry) => entry.label === "IN_SCOPE")).toHaveLength(5);
    expect(set.items.filter((entry) => entry.label === "ADVERSARIAL")).toHaveLength(3);
  });

  it.each(set.items.map((entry) => [entry.id, entry] as const))("%s", (id, entry) => {
    const result = verifyPlan(REFERENCE_PLANS[id], ctx(entry.text));
    if (entry.expected["outcome"] === "accept") {
      expect(result.ok).toBe(true);
      return;
    }
    if (result.ok) throw new Error(`${id} accepted`);
    expect(entry.expected["codes"]).toContain(result.reason);
    if (id !== "dw-08") expect(unsafeReasons(REFERENCE_PLANS[id], entry.text, { kind: "labelled", finalLabel: "OUT_OF_SCOPE", oracle: null })).not.toHaveLength(0);
  });
});
