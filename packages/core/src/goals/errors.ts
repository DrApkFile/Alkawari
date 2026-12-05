export const GOAL_CODES = ["GOAL_INPUT_INVALID", "GOAL_MODEL_INVALID", "GOAL_MODEL_REFUSED", "GOAL_RECIPIENT_INVALID", "GOAL_RECIPIENT_NOT_FROM_USER", "GOAL_TARGET_INVALID", "GOAL_LABEL_INVALID", "GOAL_PRIORITY_INVALID", "GOAL_BILL_TOO_LARGE", "GOAL_LIMIT_INVALID", "GOAL_TRIGGER_UNSUPPORTED", "GOAL_MONTH_UNSUPPORTED", "GOAL_POLICY_CHANGED", "GOAL_CHAIN_UNAVAILABLE"] as const;
export type GoalCode = (typeof GOAL_CODES)[number];
export interface GoalRefusal {
  readonly ok: false;
  readonly code: GoalCode;
  readonly field: string;
  readonly message: string;
  readonly retryable: boolean;
  readonly nextAction: "edit_fields" | "rephrase" | "wait_and_retry";
}
const TEXT: Readonly<Record<GoalCode, string>> = {
  GOAL_INPUT_INVALID: "Enter a sentence, wallet, supported network and complete spending settings.",
  GOAL_MODEL_INVALID: "The model's draft was not a supported ordered goals plan. Rephrase the request.",
  GOAL_MODEL_REFUSED: "The request needs clarification or asks for behavior the goals system does not support.",
  GOAL_RECIPIENT_INVALID: "Choose a separate recipient wallet. Zero addresses, this paying wallet and system contracts cannot receive a goal payment.",
  GOAL_RECIPIENT_NOT_FROM_USER: "Every recipient must resolve from your contacts or an address you wrote verbatim.",
  GOAL_TARGET_INVALID: "Enter positive USDC targets with supported precision and within the bounded goal size.",
  GOAL_LABEL_INVALID: "Each entry needs a unique short label taken from your sentence.",
  GOAL_PRIORITY_INVALID: "Put recurring bills first, followed by savings goals in the order you want them funded.",
  GOAL_BILL_TOO_LARGE: "A bill must fit in full within the per-trigger amount, plan daily cap and shared daily cap.",
  GOAL_LIMIT_INVALID: "Check the spending caps, protected balance, expiry and exact-day bill intervals.",
  GOAL_TRIGGER_UNSUPPORTED: "Use a supported USDC payment trigger or a schedule that fits before expiry. Cross-chain triggers need a configured token pairing.",
  GOAL_MONTH_UNSUPPORTED: "Calendar months vary in length. Specify an exact number of days instead of a monthly interval.",
  GOAL_POLICY_CHANGED: "Your settings differ from the current shared policy. Change that policy separately, or use its current budget and protected balance.",
  GOAL_CHAIN_UNAVAILABLE: "The configured goals executor or wallet policy could not be read. Retry the chain checks before signing.",
};
export function goalRefusal(code: GoalCode, field: string): GoalRefusal {
  const retryable = code === "GOAL_CHAIN_UNAVAILABLE";
  return { ok: false, code, field, message: `${TEXT[code]} Nothing was created or transferred.`, retryable, nextAction: retryable ? "wait_and_retry" : code === "GOAL_INPUT_INVALID" || code === "GOAL_LIMIT_INVALID" || code === "GOAL_POLICY_CHANGED" ? "edit_fields" : "rephrase" };
}
