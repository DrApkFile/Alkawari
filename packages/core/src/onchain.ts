export const TriggerKind = {
  TOKEN_RECEIVED: 1,
  SCHEDULE: 2,
  NFT_SENT: 3,
  APPROVAL_GIVEN: 4,
} as const;

export const ActionKind = {
  SEND_PERCENT: 1,
  SEND_FIXED: 2,
  NOTIFY: 3,
} as const;

export const RefusalReason = {
  NONE: 0,
  RULE_NOT_FOUND: 1,
  RULE_CANCELLED: 2,
  RULE_PAUSED: 3,
  RULE_EXPIRED: 4,
  REPLAYED_TRIGGER: 5,
  RUN_LIMIT: 6,
  PER_RUN_CAP: 7,
  DAILY_CAP: 8,
  INSUFFICIENT_ALLOWANCE: 9,
  INSUFFICIENT_BALANCE: 10,
  TRANSFER_FAILED: 11,
  AMOUNT_ZERO: 12,
  WRONG_ENTRY: 13,
} as const;

export type TriggerKindValue = (typeof TriggerKind)[keyof typeof TriggerKind];
export type ActionKindValue = (typeof ActionKind)[keyof typeof ActionKind];
export type RefusalReasonName = keyof typeof RefusalReason;

const TRIGGER_KIND_VALUES: readonly number[] = Object.values(TriggerKind);
const ACTION_KIND_VALUES: readonly number[] = Object.values(ActionKind);

export function isTriggerKind(value: number): value is TriggerKindValue {
  return TRIGGER_KIND_VALUES.includes(value);
}

export function isActionKind(value: number): value is ActionKindValue {
  return ACTION_KIND_VALUES.includes(value);
}
