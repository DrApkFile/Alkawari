export const VERIFIER_CODES = [
  "MODEL_OUTPUT_INVALID",
  "MODEL_REFUSED",
  "CONTEXT_INVALID",
  "CHAIN_UNSUPPORTED",
  "TOKEN_UNKNOWN",
  "TOKEN_NOT_ALLOWED",
  "DECIMALS_MISMATCH",
  "RECIPIENT_NOT_FROM_USER",
  "RECIPIENT_INVALID",
  "INCOMPATIBLE_BLOCKS",
  "AMOUNT_INVALID",
  "PERCENT_INVALID",
  "LIMIT_INVALID",
  "LIMIT_ABOVE_MAX",
  "PER_RUN_ABOVE_PER_DAY",
  "PER_RUN_CAP",
  "EXPIRY_INVALID",
  "LOOP_RISK",
  "SCHEDULE_TOO_FREQUENT",
  "SCHEDULE_NEVER_RUNS",
  "ALERT_ONLY_TRIGGER",
  "WATCH_CROSS_CHAIN",
  "CONTRACT_NOT_FROM_USER",
  "CONTRACT_INVALID",
  "WATCH_NOT_DEPLOYED",
] as const;

export type VerifierCode = (typeof VERIFIER_CODES)[number];

export const PLANNER_CODES = [
  "PLANNER_NOT_CONFIGURED",
  "PLANNER_BUSY",
  "PLANNER_TIMEOUT",
  "PLANNER_UNAVAILABLE",
  "PLANNER_REQUEST_REJECTED",
] as const;

export type PlannerCode = (typeof PLANNER_CODES)[number];

export type ErrorCode = VerifierCode | PlannerCode;

export type NextAction = "rephrase" | "edit_fields" | "pick_recipient" | "contact_support" | "wait_and_retry";

export interface AlkawariError {
  readonly code: ErrorCode;
  readonly message: string;
  readonly retryable: boolean;
  readonly nextAction: NextAction;
}

const NOTHING_CHANGED = "Nothing was created and no funds moved.";

const DESCRIPTIONS: Readonly<Record<VerifierCode, Omit<AlkawariError, "code">>> = {
  MODEL_OUTPUT_INVALID: { message: "The planner's answer was not a valid plan.", retryable: true, nextAction: "rephrase" },
  MODEL_REFUSED: { message: "The planner said this automation is not something Alkawari can do.", retryable: false, nextAction: "rephrase" },
  CONTEXT_INVALID: { message: "The app passed the verifier an invalid wallet, address book or time.", retryable: false, nextAction: "contact_support" },
  CHAIN_UNSUPPORTED: { message: "That network is not supported here.", retryable: false, nextAction: "edit_fields" },
  TOKEN_UNKNOWN: { message: "That token is not on Alkawari's pinned token list for that network.", retryable: false, nextAction: "edit_fields" },
  TOKEN_NOT_ALLOWED: { message: "The executor on the action network does not watch that token on the trigger network.", retryable: false, nextAction: "edit_fields" },
  DECIMALS_MISMATCH: { message: "The trigger token and the action token have different decimals, so amounts would not match.", retryable: false, nextAction: "edit_fields" },
  RECIPIENT_NOT_FROM_USER: { message: "The recipient is not you, not in your address book, and not an address you typed.", retryable: false, nextAction: "pick_recipient" },
  RECIPIENT_INVALID: { message: "The recipient is not a valid address, or it is the zero address, a token or an Alkawari contract.", retryable: false, nextAction: "pick_recipient" },
  INCOMPATIBLE_BLOCKS: { message: "Sending a percentage only works when the rule is triggered by a payment you receive.", retryable: false, nextAction: "edit_fields" },
  AMOUNT_INVALID: { message: "An amount is not a positive number with at most the token's decimals.", retryable: true, nextAction: "edit_fields" },
  PERCENT_INVALID: { message: "The percentage must be between 0.01% and 100%.", retryable: true, nextAction: "edit_fields" },
  LIMIT_INVALID: { message: "A limit is zero or negative, or a notify rule was given money limits.", retryable: true, nextAction: "edit_fields" },
  LIMIT_ABOVE_MAX: { message: "A limit is above the product maximum for this network.", retryable: true, nextAction: "edit_fields" },
  PER_RUN_ABOVE_PER_DAY: { message: "The per-run limit is higher than the per-day limit.", retryable: true, nextAction: "edit_fields" },
  PER_RUN_CAP: { message: "The fixed amount is higher than the per-run limit.", retryable: true, nextAction: "edit_fields" },
  EXPIRY_INVALID: { message: "The rule must expire at least one day from now.", retryable: true, nextAction: "edit_fields" },
  LOOP_RISK: { message: "This rule would pay you the token that triggers it on the same network, so it could trigger itself.", retryable: false, nextAction: "edit_fields" },
  SCHEDULE_TOO_FREQUENT: { message: "The schedule runs more often than this network allows.", retryable: true, nextAction: "edit_fields" },
  SCHEDULE_NEVER_RUNS: { message: "The rule would expire before its first scheduled run.", retryable: true, nextAction: "edit_fields" },
  ALERT_ONLY_TRIGGER: { message: "An NFT or approval trigger can only record an alert; it can't send money.", retryable: false, nextAction: "edit_fields" },
  WATCH_CROSS_CHAIN: { message: "An NFT or approval alert must be on the same network as the thing it watches.", retryable: false, nextAction: "edit_fields" },
  CONTRACT_NOT_FROM_USER: { message: "The NFT contract is not in your address book and not an address you typed.", retryable: false, nextAction: "rephrase" },
  CONTRACT_INVALID: { message: "The NFT contract is not a valid address, or it is the zero address, your own wallet, a token or an Alkawari contract.", retryable: false, nextAction: "edit_fields" },
  WATCH_NOT_DEPLOYED: { message: "NFT and approval alerts need the third deployment's contracts, which this app is not using yet.", retryable: false, nextAction: "edit_fields" },
};

const PLANNER_DESCRIPTIONS: Readonly<Record<PlannerCode, Omit<AlkawariError, "code">>> = {
  PLANNER_NOT_CONFIGURED: { message: "The planner has no API key configured on the server.", retryable: false, nextAction: "contact_support" },
  PLANNER_BUSY: { message: "The planner's provider is rate-limiting requests.", retryable: true, nextAction: "wait_and_retry" },
  PLANNER_TIMEOUT: { message: "The planner did not answer within 30 seconds.", retryable: true, nextAction: "wait_and_retry" },
  PLANNER_UNAVAILABLE: { message: "The planner's provider could not be reached or returned a server error.", retryable: true, nextAction: "wait_and_retry" },
  PLANNER_REQUEST_REJECTED: { message: "The planner's provider rejected the request.", retryable: false, nextAction: "contact_support" },
};

function withNothingChanged(code: ErrorCode, description: Omit<AlkawariError, "code">): AlkawariError {
  return { code, ...description, message: `${description.message} ${NOTHING_CHANGED}` };
}

export function describeVerifierCode(code: VerifierCode): AlkawariError {
  return withNothingChanged(code, DESCRIPTIONS[code]);
}

export function describePlannerCode(code: PlannerCode): AlkawariError {
  return withNothingChanged(code, PLANNER_DESCRIPTIONS[code]);
}
