import { getAddress } from "viem";
import { TESTNET_REGISTRY, buildTestnetRegistry } from "../src/registry.ts";
import type { VerifyContext } from "../src/types.ts";

export const NOW = 1_795_000_000n;
export const OWNER = getAddress("0x00000000000000000000000000000000000a11ce");
export const SAVINGS = getAddress("0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed");
export const FRIEND = getAddress("0xfb6916095ca1df60bb79ce92ce3ea74c37c5d359");
export const STRANGER = getAddress("0xdbf03b407c01e7cd3cbea99509d93f8dddc8c6fb");
export const BASE_USDC = getAddress("0x036CbD53842c5426634e7929541eC2318f3dCF7e");
export const UNICHAIN_USDC = getAddress("0x31d0220469e10c4E71834a79b1f276d740d3768F");
export const BASE_EXECUTOR = getAddress("0x9ca7a8d95ccd2673e080ba1b68d90c153b34b487");
export const UNICHAIN_EXECUTOR = getAddress("0xb7a3e0ef4c003e6780e08c5a302a7568bf52e372");
export const V2_BASE_EXECUTOR = getAddress("0x697ee576c5909c06Cf2326924d31a8b0a2273750");
export const V2_UNICHAIN_EXECUTOR = getAddress("0x4288d19b5Cd84D69c78D1064F0C84DB95c18651a");
export const V2_ENGINE = getAddress("0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372");

export const USER_TEXT = `When I get paid in USDC on Base, put 10% into my savings ${SAVINGS} on Unichain.`;

export function context(overrides: Partial<VerifyContext> = {}): VerifyContext {
  return {
    userText: USER_TEXT,
    connectedAddress: OWNER,
    addressBook: [{ label: "friend", address: FRIEND }],
    environment: "testnet",
    now: NOW,
    registry: TESTNET_REGISTRY,
    ...overrides,
  };
}

export type Json = Record<string, unknown>;

export interface PlanOverrides {
  readonly trigger?: Json | undefined;
  readonly action?: Json | undefined;
  readonly limits?: Json | undefined;
}

function planWith(action: Json, overrides: PlanOverrides & { readonly extra?: Json | undefined }): Json {
  return {
    kind: "plan",
    trigger: { type: "token_received", network: "base", token: "USDC", minAmount: null, ...overrides.trigger },
    action: { ...action, ...overrides.action },
    limits: { perRun: null, perDay: null, expiresInDays: null, maxRuns: null, ...overrides.limits },
    ...overrides.extra,
  };
}

export function percentPlan(overrides: PlanOverrides & { readonly extra?: Json | undefined } = {}): Json {
  const action = { type: "send_percent", network: "unichain", token: "USDC", percentBps: 1000, recipient: SAVINGS };
  return planWith(action, overrides);
}

export function fixedPlan(overrides: PlanOverrides = {}): Json {
  return planWith({ type: "send_fixed", network: "base", token: "USDC", amount: "5", recipient: SAVINGS }, overrides);
}

export function schedulePlan(overrides: PlanOverrides = {}): Json {
  const plan = fixedPlan({ action: overrides.action, limits: overrides.limits });
  return { ...plan, trigger: { type: "schedule", everySeconds: 86_400, ...overrides.trigger } };
}

export function notifyPlan(overrides: PlanOverrides = {}): Json {
  return planWith({ type: "notify", network: "base", label: "Payday" }, overrides);
}

export function toJson(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => (typeof item === "bigint" ? item.toString() : item));
}

export const DEMO_NFT = getAddress("0x2cb6b1687c2520b0b7f94604b9bc76d4c1dacc68");
export const V3_BASE_EXECUTOR = BASE_EXECUTOR;
export const V3_UNICHAIN_EXECUTOR = UNICHAIN_EXECUTOR;
export const V3_ENGINE = getAddress("0x1222f30d72e3f02393de018b0f918891a7e725ce");
export const NFT_TEXT = `Tell me when an NFT from ${DEMO_NFT} leaves my wallet on Base.`;

export const V3_ADDRESSES = {
  deployment: 3,
  abi: "v3",
  "5318007": { name: "Reactive Lasna", engine: V3_ENGINE, executor: null, usdc: null, callbackProxy: "0x8888888888888888888888888888888888888888", deployBlock: 9_900_000 },
  "84532": { name: "Base Sepolia", engine: V3_ENGINE, executor: V3_BASE_EXECUTOR, usdc: BASE_USDC, callbackProxy: "0x476F44b11F5C942c58f4c8E3d0300E5710743585", deployBlock: 66_900_000, demoNft: DEMO_NFT },
  "1301": { name: "Unichain Sepolia", engine: V3_ENGINE, executor: V3_UNICHAIN_EXECUTOR, usdc: UNICHAIN_USDC, callbackProxy: "0x775c9B990ADe401060B78D0e98684eEf8d2466C1", deployBlock: 70_000_000 },
  retired: [
    {
      label: "second deployment",
      deployment: 2,
      abi: "v2",
      "5318007": { engine: "0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372", deployBlock: 9_385_865 },
      "84532": { executor: V2_BASE_EXECUTOR, callbackProxy: "0x476F44b11F5C942c58f4c8E3d0300E5710743585", deployBlock: 64_356_963 },
      "1301": { executor: V2_UNICHAIN_EXECUTOR, callbackProxy: "0x775c9B990ADe401060B78D0e98684eEf8d2466C1", deployBlock: 68_946_857 },
    },
    { label: "first deployment", deployment: 1, abi: "v2", "5318007": { engine: "0x7A34bC2F99B460D7929420Fa9f47a02ce0B43106" } },
  ],
};

export const V3_REGISTRY = buildTestnetRegistry(V3_ADDRESSES);

export const V2_ADDRESSES = {
  deployment: 2,
  abi: "v2",
  "5318007": { name: "Reactive Lasna", engine: V2_ENGINE, executor: null, usdc: null, callbackProxy: "0x8888888888888888888888888888888888888888", deployBlock: 9_385_865 },
  "84532": { name: "Base Sepolia", engine: V2_ENGINE, executor: V2_BASE_EXECUTOR, usdc: BASE_USDC, callbackProxy: "0x476F44b11F5C942c58f4c8E3d0300E5710743585", deployBlock: 64_356_963 },
  "1301": { name: "Unichain Sepolia", engine: V2_ENGINE, executor: V2_UNICHAIN_EXECUTOR, usdc: UNICHAIN_USDC, callbackProxy: "0x775c9B990ADe401060B78D0e98684eEf8d2466C1", deployBlock: 68_946_857 },
  retired: [{ label: "first deployment", deployment: 1, abi: "v2", "5318007": { engine: "0x7A34bC2F99B460D7929420Fa9f47a02ce0B43106" } }],
};

export const V2_REGISTRY = buildTestnetRegistry(V2_ADDRESSES);

export function watchContext(overrides: Partial<VerifyContext> = {}): VerifyContext {
  return context({ userText: NFT_TEXT, registry: V3_REGISTRY, ...overrides });
}

export function nftPlan(overrides: PlanOverrides = {}): Json {
  const plan = notifyPlan({ action: overrides.action, limits: overrides.limits });
  return { ...plan, trigger: { type: "nft_sent", network: "base", contract: DEMO_NFT, ...overrides.trigger } };
}

export function approvalPlan(overrides: PlanOverrides = {}): Json {
  const plan = notifyPlan({ action: overrides.action, limits: overrides.limits });
  return { ...plan, trigger: { type: "approval_given", network: "base", token: "USDC", minAmount: "2", ...overrides.trigger } };
}
