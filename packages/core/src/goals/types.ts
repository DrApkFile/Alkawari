import type { Address, Hex } from "viem";
import type { Registry } from "../registry.ts";
import type { AddressBookEntry, RecipientSource } from "../types.ts";

export interface GoalDeployment {
  readonly executor: Address;
  readonly engine: Address;
}
export interface GoalPolicyRead {
  readonly perDay: bigint;
  readonly protectedBalance: bigint;
  readonly version: bigint;
  readonly paused: boolean;
}
export interface GoalVerifyContext {
  readonly userText: string;
  readonly connectedAddress: string;
  readonly addressBook: readonly AddressBookEntry[];
  readonly registry: Registry;
  readonly now: bigint;
  readonly deployment: GoalDeployment | null;
  readonly policy: GoalPolicyRead | null;
  readonly protectedGoalAddresses: readonly Address[];
}
export interface VerifiedGoalItem {
  readonly label: string;
  readonly recipient: Address;
  readonly recipientSource: RecipientSource;
  readonly target: bigint;
  readonly intervalSeconds: bigint;
}
export interface GoalTerms {
  readonly triggerKind: number;
  readonly triggerChainId: bigint;
  readonly triggerToken: Address;
  readonly minAmount: bigint;
  readonly everySeconds: bigint;
  readonly perRun: bigint;
  readonly perDay: bigint;
  readonly expiresAt: bigint;
  readonly walletPerDay: bigint;
  readonly protectedBalance: bigint;
  readonly expectedPolicyVersion: bigint | null;
}
export interface VerifiedGoals {
  readonly owner: Address;
  readonly chainId: number;
  readonly chainName: string;
  readonly triggerChainName: string | null;
  readonly token: Address;
  readonly deployment: GoalDeployment | null;
  readonly policyPaused: boolean | null;
  readonly terms: GoalTerms;
  readonly items: readonly VerifiedGoalItem[];
  readonly approval: bigint;
}
export interface CheckedGoals {
  readonly ok: true;
  readonly plan: VerifiedGoals;
  readonly summary: string;
  readonly summaryHash: Hex;
}
