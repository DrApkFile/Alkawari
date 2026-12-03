import { describe, expect, it } from "vitest";
import { TESTNET_REGISTRY } from "@alkawari/core";
import { CURRENT_DEPLOYMENT, deploymentFor, knownDeployments, LEGACY_DEPLOYMENT } from "../src/lib/chains.ts";
import { legacyRuleHref, parseRuleParams, ruleHref } from "../src/lib/ruleParams.ts";

describe("rule links carry the deployment", () => {
  it("builds /rule/<deployment>/<chain>/<id> with the receipt suffix and block hint", () => {
    expect(ruleHref(3, 84532, 7n, 100n)).toBe("/rule/3/84532/7?from=100");
    expect(ruleHref(2, 1301, "2", "69418870", true)).toBe("/rule/2/1301/2/receipt?from=69418870");
    expect(ruleHref(2, 1301, 2n, null)).toBe("/rule/2/1301/2");
  });

  it("an old /rule/<chain>/<id> link goes to deployment 2, keeping a valid hint and dropping a bad one", () => {
    expect(legacyRuleHref("1301", "2", "69418870", true)).toBe("/rule/2/1301/2/receipt?from=69418870");
    expect(legacyRuleHref("84532", "1", "abc", false)).toBe("/rule/2/84532/1");
  });

  it("parses a known deployment and refuses an unknown one, a non-action chain and rule 0", () => {
    expect(parseRuleParams("2", "1301", "2", "5")).toEqual({ deployment: 2, chainId: 1301, ruleId: 2n, fromHint: 5n });
    expect(parseRuleParams("99", "1301", "2", undefined)).toBeNull();
    expect(parseRuleParams("2", "5318007", "2", undefined)).toBeNull();
    expect(parseRuleParams("2", "1301", "0", undefined)).toBeNull();
  });

  it("deployment 2 is the legacy one, and every known deployment names its executor per chain", () => {
    expect(LEGACY_DEPLOYMENT).toBe(2);
    expect(CURRENT_DEPLOYMENT).toBe(TESTNET_REGISTRY.deployment);
    expect(knownDeployments()).toContain(LEGACY_DEPLOYMENT);
    expect(deploymentFor(2, 1301)?.executor).toBe("0x4288d19b5Cd84D69c78D1064F0C84DB95c18651a");
    expect(deploymentFor(2, 1301)?.abi).toBe("v2");
    expect(deploymentFor(99, 1301)).toBeNull();
  });
});
