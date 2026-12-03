import { describe, expect, it } from "vitest";
import { VERIFIER_CODES, describeVerifierCode, type VerifierCode } from "../src/errors.ts";
import { TESTNET_REGISTRY, type Registry } from "../src/registry.ts";
import { verifyPlan } from "../src/verify/verifyPlan.ts";
import type { VerifyContext } from "../src/types.ts";
import { DEMO_NFT, STRANGER, V2_REGISTRY, approvalPlan, context, fixedPlan, nftPlan, notifyPlan, percentPlan, schedulePlan, watchContext } from "./helpers.ts";

function withEighteenDecimalBaseUsdc(): Registry {
  return {
    ...TESTNET_REGISTRY,
    chains: TESTNET_REGISTRY.chains.map((chain) =>
      chain.network === "base" ? { ...chain, tokens: chain.tokens.map((token) => ({ ...token, decimals: 18 })) } : chain,
    ),
  };
}

const FIXTURES: Record<VerifierCode, { raw: unknown; context?: VerifyContext }> = {
  MODEL_OUTPUT_INVALID: { raw: { kind: "plan" } },
  MODEL_REFUSED: { raw: { kind: "refusal", reason: "NEEDS_BRIDGE", explanation: "" } },
  CONTEXT_INVALID: { raw: fixedPlan(), context: context({ now: -1n }) },
  CHAIN_UNSUPPORTED: { raw: fixedPlan({ action: { network: "solana" } }) },
  TOKEN_UNKNOWN: { raw: fixedPlan({ action: { token: "WETH" } }) },
  TOKEN_NOT_ALLOWED: { raw: fixedPlan({ trigger: { network: "unichain" } }) },
  DECIMALS_MISMATCH: { raw: percentPlan(), context: context({ registry: withEighteenDecimalBaseUsdc() }) },
  RECIPIENT_NOT_FROM_USER: { raw: fixedPlan({ action: { recipient: STRANGER } }) },
  RECIPIENT_INVALID: { raw: fixedPlan({ action: { recipient: "0xnot-an-address" } }) },
  INCOMPATIBLE_BLOCKS: { raw: { ...percentPlan(), trigger: { type: "schedule", everySeconds: 600 } } },
  AMOUNT_INVALID: { raw: fixedPlan({ action: { amount: "1.2345678" } }) },
  PERCENT_INVALID: { raw: percentPlan({ action: { percentBps: 20_000 } }) },
  LIMIT_INVALID: { raw: fixedPlan({ limits: { perRun: "0" } }) },
  LIMIT_ABOVE_MAX: { raw: fixedPlan({ limits: { perDay: "5000" } }) },
  PER_RUN_ABOVE_PER_DAY: { raw: fixedPlan({ limits: { perRun: "20", perDay: "10" } }) },
  PER_RUN_CAP: { raw: fixedPlan({ action: { amount: "20" }, limits: { perRun: "10" } }) },
  EXPIRY_INVALID: { raw: fixedPlan({ limits: { expiresInDays: 0 } }) },
  LOOP_RISK: { raw: fixedPlan({ action: { recipient: "self" } }) },
  SCHEDULE_TOO_FREQUENT: { raw: schedulePlan({ trigger: { everySeconds: 60 } }) },
  SCHEDULE_NEVER_RUNS: { raw: schedulePlan({ trigger: { everySeconds: 3 * 86_400 }, limits: { expiresInDays: 2 } }) },
  ALERT_ONLY_TRIGGER: { raw: { ...fixedPlan(), trigger: { type: "nft_sent", network: "base", contract: DEMO_NFT } }, context: watchContext() },
  WATCH_CROSS_CHAIN: { raw: nftPlan({ action: { network: "unichain" } }), context: watchContext() },
  CONTRACT_NOT_FROM_USER: { raw: nftPlan({ trigger: { contract: STRANGER } }), context: watchContext() },
  CONTRACT_INVALID: { raw: nftPlan({ trigger: { contract: "self" } }), context: watchContext() },
  WATCH_NOT_DEPLOYED: { raw: approvalPlan(), context: context({ registry: V2_REGISTRY }) },
};

describe("verifier refusal codes form a closed list", () => {
  it.each(VERIFIER_CODES.map((code) => [code]))("%s has a fixture that produces it", (code) => {
    const fixture = FIXTURES[code];
    expect(verifyPlan(fixture.raw, fixture.context ?? context())).toMatchObject({ ok: false, reason: code });
  });

  it.each(VERIFIER_CODES.map((code) => [code]))("%s describes itself and says nothing changed", (code) => {
    const description = describeVerifierCode(code);
    expect(description.code).toBe(code);
    expect(description.message).toContain("Nothing was created and no funds moved.");
  });

  it("accepts the notify control case with an unchanged registry", () => {
    expect(verifyPlan(notifyPlan(), context()).ok).toBe(true);
  });
});
