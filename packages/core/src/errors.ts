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
] as const;

export type VerifierCode = (typeof VERIFIER_CODES)[number];

export type NextAction = "rephrase" | "edit_fields" | "pick_recipient" | "contact_support";

export interface AlkawariError {
  readonly code: VerifierCode;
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
};

export function describeVerifierCode(code: VerifierCode): AlkawariError {
  const description = DESCRIPTIONS[code];
  return { code, ...description, message: `${description.message} ${NOTHING_CHANGED}` };
}
