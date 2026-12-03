import type { Address } from "viem";
import type { VerifierCode } from "./errors.ts";
import type { ActionKindValue, TriggerKindValue } from "./onchain.ts";
import type { Registry } from "./registry.ts";
import type { ModelRefusalReason } from "./schema/plan.ts";

export interface RuleInput {
  readonly triggerKind: TriggerKindValue;
  readonly triggerChainId: bigint;
  readonly triggerToken: Address;
  readonly minAmount: bigint;
  readonly everySeconds: bigint;
  readonly actionKind: ActionKindValue;
  readonly actionToken: Address;
  readonly recipient: Address;
  readonly amount: bigint;
  readonly percentBps: number;
  readonly perRun: bigint;
  readonly perDay: bigint;
  readonly expiresAt: bigint;
  readonly maxRuns: number;
}

export type LimitSource = "user" | "default" | "none";

export type RecipientSource =
  | { readonly kind: "self" }
  | { readonly kind: "address_book"; readonly label: string }
  | { readonly kind: "user_text" }
  | { readonly kind: "none" };

export interface DisplayToken {
  readonly symbol: string;
  readonly decimals: number;
}

export interface PlanDisplay {
  readonly triggerChainName: string | null;
  readonly triggerToken: DisplayToken | null;
  readonly actionChainName: string;
  readonly actionToken: DisplayToken | null;
}

export interface ApprovalBudget {
  readonly token: Address;
  readonly amount: bigint;
  readonly perDay: bigint;
  readonly days: bigint;
}

export interface VerifiedPlan {
  readonly environment: "testnet";
  readonly owner: Address;
  readonly actionChainId: number;
  readonly executor: Address;
  readonly ruleInput: RuleInput;
  readonly limitsSource: {
    readonly perRun: LimitSource;
    readonly perDay: LimitSource;
    readonly expiry: LimitSource;
    readonly maxRuns: LimitSource;
  };
  readonly recipientSource: RecipientSource;
  readonly contractSource: RecipientSource;
  readonly approval: ApprovalBudget;
  readonly display: PlanDisplay;
}

export interface AddressBookEntry {
  readonly label: string;
  readonly address: string;
}

export interface VerifyContext {
  readonly userText: string;
  readonly connectedAddress: string;
  readonly addressBook: readonly AddressBookEntry[];
  readonly environment: "testnet" | "mainnet";
  readonly now: bigint;
  readonly registry: Registry;
}

export interface VerifyRefusal {
  readonly ok: false;
  readonly reason: VerifierCode;
  readonly field: string;
  readonly modelReason?: ModelRefusalReason;
}

export interface VerifyAccepted {
  readonly ok: true;
  readonly plan: VerifiedPlan;
  readonly summary: string;
}

export type VerifyResult = VerifyAccepted | VerifyRefusal;
