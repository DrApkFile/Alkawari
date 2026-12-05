import { TESTNET_REGISTRY } from "../../src/registry.ts";
import type { GoalModel, GoalSettings, GoalVerifyContext } from "../../src/goals/index.ts";

export const GOAL_TEST_OWNER = "0x2B40C3271B664f096D888569577dA82bFF6Cf234";
export const GOAL_TEST_RECIPIENT = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
export const GOAL_TEST_EXECUTOR = "0x1111111111111111111111111111111111111111";
export const GOAL_TEST_ENGINE = "0x2222222222222222222222222222222222222222";
export const GOAL_TEST_NOW = 1_796_272_000n;
export const GOAL_TEST_TEXT = "When I get USDC on Base, pay 3 USDC rent to landlord every day first, then save 5 USDC for trip to savings";
export const GOAL_TEST_SETTINGS: GoalSettings = { network: "base", perRun: "10", perDay: "20", walletPerDay: "30", protectedBalance: "50", expiresInDays: 7 };
export const GOAL_TEST_MODEL: GoalModel = { kind: "goals", trigger: { type: "token_received", network: "base", minAmount: null }, items: [{ label: "rent", recipient: "book:landlord", target: "3", repeatDays: 1 }, { label: "trip", recipient: "book:savings", target: "5", repeatDays: null }] };
export function goalContext(overrides: Partial<GoalVerifyContext> = {}): GoalVerifyContext {
  return { userText: GOAL_TEST_TEXT, connectedAddress: GOAL_TEST_OWNER, addressBook: [{ label: "landlord", address: GOAL_TEST_RECIPIENT }, { label: "savings", address: GOAL_TEST_RECIPIENT }], registry: TESTNET_REGISTRY, now: GOAL_TEST_NOW, deployment: { executor: GOAL_TEST_EXECUTOR, engine: GOAL_TEST_ENGINE }, policy: { version: 0n, perDay: 0n, protectedBalance: 0n, paused: false }, protectedGoalAddresses: [GOAL_TEST_EXECUTOR, GOAL_TEST_ENGINE], ...overrides };
}
