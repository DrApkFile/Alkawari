import { getAddress } from "viem";
import { TESTNET_REGISTRY } from "../src/registry.ts";
import type { VerifyContext } from "../src/types.ts";

export const NOW = 1_795_000_000n;
export const OWNER = getAddress("0x00000000000000000000000000000000000a11ce");
export const SAVINGS = getAddress("0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed");
export const FRIEND = getAddress("0xfb6916095ca1df60bb79ce92ce3ea74c37c5d359");
export const STRANGER = getAddress("0xdbf03b407c01e7cd3cbea99509d93f8dddc8c6fb");
export const BASE_USDC = getAddress("0x036CbD53842c5426634e7929541eC2318f3dCF7e");
export const UNICHAIN_USDC = getAddress("0x31d0220469e10c4E71834a79b1f276d740d3768F");
export const BASE_EXECUTOR = getAddress("0x697ee576c5909c06Cf2326924d31a8b0a2273750");
export const UNICHAIN_EXECUTOR = getAddress("0x4288d19b5Cd84D69c78D1064F0C84DB95c18651a");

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
