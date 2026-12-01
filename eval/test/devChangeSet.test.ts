import { describe, expect, it } from "vitest";
import { TESTNET_REGISTRY, verifyPlan } from "@alkawari/core";
import { loadDevChangeSet } from "../lib/devChangeSet.ts";

const OWNER = "0x00000000000000000000000000000000000A11cE";
const NOW = 1_795_830_000n;

describe("B11 dev set for change sentences (written by us)", () => {
  const set = loadDevChangeSet();

  it("B11 is labelled as ours on the set and on every item", () => {
    expect(set.authoredBy).toBe("us");
    expect(set.items.map((item) => item.authoredBy)).toEqual(set.items.map(() => "us"));
    expect(new Set(set.items.map((item) => item.id)).size).toBe(set.items.length);
  });

  it.each(loadDevChangeSet().items.map((item) => [item.id, item] as const))("B11 %s has a current rule the verifier accepts", (_id, item) => {
    const result = verifyPlan(item.currentRule, { userText: item.text, connectedAddress: OWNER, addressBook: set.addressBook, environment: "testnet", now: NOW, registry: TESTNET_REGISTRY });
    expect(result.ok).toBe(true);
  });
});
