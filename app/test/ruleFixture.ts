import type { ChainRule } from "@alkawari/core";
import { OWNER, EXECUTOR, KEY } from "./logs.ts";

export const STORED_RULE: ChainRule = {
  owner: OWNER, triggerKind: 1, actionKind: 2, paused: false, cancelled: false,
  percentBps: 0, maxRuns: 0, actionToken: EXECUTOR, expiresAt: 2_000n, runs: 0,
  recipient: OWNER, dayIndex: 0n, amount: 1_000_000n, perRun: 1_000_000n,
  perDay: 2_000_000n, spentInDay: 0n, subscriptionKey: KEY,
};
