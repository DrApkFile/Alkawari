import { describe, expect, it } from "vitest";
import { getAddress } from "viem";
import { RULE_INPUT_COMPONENTS } from "../src/encode/createRule.ts";
import { RULE_COMPONENTS } from "../src/readback/chainRule.ts";
import { MAINNET_LIMITS, SHARED_LIMITS, TESTNET_LIMITS } from "../src/limits.ts";
import { ActionKind, RefusalReason, TriggerKind } from "../src/onchain.ts";
import { TESTNET_REGISTRY, USDC_DECIMALS } from "../src/registry.ts";
import { libraryBody, literalConstant, readContract, solidityConstants, structFields } from "./solidity-source.ts";

const limitsSource = solidityConstants(readContract("src/AlkawariLimits.sol"));
const typesSource = readContract("src/AlkawariTypes.sol");

function typescriptLimits(): Map<string, bigint> {
  const entries = new Map<string, bigint>();
  for (const [name, value] of Object.entries<bigint>(TESTNET_LIMITS)) entries.set(`TESTNET_${name}`, value);
  for (const [name, value] of Object.entries<bigint>(MAINNET_LIMITS)) entries.set(`MAINNET_${name}`, value);
  for (const [name, value] of Object.entries<bigint>(SHARED_LIMITS)) entries.set(name, value);
  return entries;
}

describe("limits parity with AlkawariLimits.sol", () => {
  it("parses a non-trivial number of Solidity constants", () => {
    expect(limitsSource.size).toBeGreaterThanOrEqual(27);
  });

  it("has a TypeScript constant with the same value for every Solidity constant, and no extras", () => {
    expect(Object.fromEntries(typescriptLimits())).toEqual(Object.fromEntries(limitsSource));
  });
});

describe("on-chain enum parity with AlkawariTypes.sol", () => {
  it.each([
    ["TriggerKind", TriggerKind],
    ["ActionKind", ActionKind],
    ["RefusalReason", RefusalReason],
  ] as const)("mirrors every %s value", (library, mirror) => {
    const solidity = Object.fromEntries(solidityConstants(libraryBody(typesSource, library)));
    const typescript = Object.fromEntries(Object.entries(mirror).map(([name, value]) => [name, BigInt(value)]));
    expect(typescript).toEqual(solidity);
  });

  it("encodes RuleInput with the same field names, types and order as the Solidity struct", () => {
    const fields = structFields(typesSource, "RuleInput");
    expect(RULE_INPUT_COMPONENTS.map(({ name, type }) => ({ type, name }))).toEqual(fields);
  });

  it("R04 reads back getRule with the same field names, types and order as the Solidity Rule struct", () => {
    const fields = structFields(typesSource, "Rule");
    expect(RULE_COMPONENTS.map(({ name, type }) => ({ type, name }))).toEqual(fields);
  });

  it("R04 recomputes the subscription key the way ExecutorChecks stores it", () => {
    const checks = readContract("src/ExecutorChecks.sol");
    expect(checks).toContain('SCHEDULE_SUBSCRIPTION = keccak256("alkawari.schedule");');
    expect(checks).toContain("return keccak256(abi.encode(input_.triggerChainId, input_.triggerToken, msg.sender));");
  });
});

describe("token registry parity with addresses.json and the deploy script", () => {
  const addresses = JSON.parse(readContract("addresses.json")) as Record<string, Record<string, string | null>>;

  it.each(TESTNET_REGISTRY.chains.map((chain) => [chain.chainId, chain] as const))(
    "takes chain %i's executor, engine, proxy and USDC from addresses.json",
    (chainId, chain) => {
      const entry = addresses[String(chainId)];
      expect(entry).toBeDefined();
      expect(chain.executor).toBe(getAddress(String(entry?.["executor"])));
      expect(chain.engine).toBe(getAddress(String(entry?.["engine"])));
      expect(chain.callbackProxy).toBe(getAddress(String(entry?.["callbackProxy"])));
      expect(chain.tokens.map((token) => token.address)).toEqual([getAddress(String(entry?.["usdc"]))]);
    },
  );

  it("uses the USDC decimals the deploy script requires", () => {
    expect(BigInt(USDC_DECIMALS)).toBe(literalConstant(readContract("script/Deploy.s.sol"), "USDC_DECIMALS"));
  });

  it("pairs Base Sepolia USDC with Unichain USDC only on the Unichain executor, as the deploy script does", () => {
    const pairs = TESTNET_REGISTRY.chains.map((chain) => [
      chain.chainId,
      chain.triggerPairings.map((pairing) => pairing.triggerChainId),
    ]);
    expect(pairs).toEqual([
      [84532, [84532]],
      [1301, [1301, 84532]],
    ]);
  });
});

describe("deployment 3 getRule and watch keys", () => {
  const types = readContract("src/AlkawariTypes.sol");

  it("R04 the full getRule ABI matches the Solidity RuleView struct field for field", async () => {
    const { RULE_VIEW_COMPONENTS } = await import("../src/readback/chainRule.ts");
    expect(RULE_VIEW_COMPONENTS.map(({ name, type }) => ({ type, name }))).toEqual(structFields(types, "RuleView"));
  });

  it("R04 the watch subscription key is built the way ExecutorChecks builds it", () => {
    expect(readContract("src/ExecutorChecks.sol")).toContain(
      "return keccak256(abi.encode(input_.triggerKind, input_.triggerChainId, input_.triggerToken, msg.sender));",
    );
  });
});
