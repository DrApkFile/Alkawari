import { describe, expect, it } from "vitest";
import { z } from "zod";
import verified from "../../evidence/chips-verified.json" with { type: "json" };
import { DEMO_ADDRESS_BOOK } from "../src/lib/break/demo.ts";
import { EXAMPLE_SENTENCES } from "../src/lib/exampleSentences.ts";
import { MAX_CORRECTIONS, sentenceGaps } from "../src/lib/sentenceGaps.ts";

const OLD_JUDGE_SENTENCE = "send 10% of what I get paid to my savings";
const evidence = z.object({ results: z.array(z.object({ sentence: z.string(), verified: z.boolean() }).loose()) }).loose().parse(verified);
const verifiedSentences = new Set(evidence.results.filter((result) => result.verified).map((result) => result.sentence));

describe("AMBIGUOUS help: code, not the model, says what the sentence lacks", () => {
  it("the judge's old sentence lacks the token and the network, and both corrections were verified live", () => {
    const gaps = sentenceGaps(OLD_JUDGE_SENTENCE, DEMO_ADDRESS_BOOK);
    expect(gaps.missing).toEqual(["token", "chain"]);
    expect(gaps.corrections).toEqual(["When I get USDC on Base, send 10% to my savings", "When I get USDC on Unichain, send 10% to my savings"]);
    for (const correction of gaps.corrections) expect(verifiedSentences.has(correction)).toBe(true);
  });

  it.each([
    ["pay mum when money comes in", ["token", "chain", "amount"]],
    ["When I get USDC on Base, send some to savings", ["amount"]],
    ["When I get USDC on Base, send 10%", ["recipient"]],
    ["send 5 usdc to 0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed on unichain", []],
    ["send 10 percent to my savings on base in usdc", []],
    ["When I get USDC on Base, send $3 to mum", []],
  ])("finds what %j lacks: %j", (sentence, missing) => {
    expect(sentenceGaps(sentence, DEMO_ADDRESS_BOOK).missing).toEqual(missing);
  });

  it("keeps what the sentence says and fills only what it lacks, at most three examples", () => {
    expect(sentenceGaps("send 2 USDC to mum", DEMO_ADDRESS_BOOK).corrections).toEqual(["When I get USDC on Base, send 2 USDC to my mum", "When I get USDC on Unichain, send 2 USDC to my mum"]);
    expect(sentenceGaps("send 10% on Unichain", DEMO_ADDRESS_BOOK).corrections).toEqual(["When I get USDC on Unichain, send 10% to my savings", "When I get USDC on Unichain, send 10% to my mum"]);
    expect(sentenceGaps("send money", [...DEMO_ADDRESS_BOOK, { label: "rent", address: "0x0000000000000000000000000000000000000001" }]).corrections.length).toBeLessThanOrEqual(MAX_CORRECTIONS);
  });

  it("with no contacts and no address, says who is missing and offers no made-up recipient", () => {
    const gaps = sentenceGaps("When I get USDC on Base, send 10%", []);
    expect(gaps.missing).toEqual(["recipient"]);
    expect(gaps.corrections).toEqual([]);
  });

  it("a contact name inside another word is not a recipient", () => {
    expect(sentenceGaps("send 10% USDC on Base to mummy", DEMO_ADDRESS_BOOK).missing).toEqual(["recipient"]);
  });
});

describe("example chips", () => {
  it("every chip was verified live through /api/plan with the demo contacts on every try (evidence/chips-verified.json)", () => {
    for (const sentence of EXAMPLE_SENTENCES) expect(verifiedSentences.has(sentence)).toBe(true);
  });

  it("every chip names its token, network, recipient and amount", () => {
    for (const sentence of EXAMPLE_SENTENCES) expect(sentenceGaps(sentence, DEMO_ADDRESS_BOOK).missing).toEqual([]);
  });
});
