// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

library TriggerKind {
    uint8 internal constant TOKEN_RECEIVED = 1;
    uint8 internal constant SCHEDULE = 2;
    uint8 internal constant NFT_SENT = 3;
    uint8 internal constant APPROVAL_GIVEN = 4;
}

library ActionKind {
    uint8 internal constant SEND_PERCENT = 1;
    uint8 internal constant SEND_FIXED = 2;
    uint8 internal constant NOTIFY = 3;
}

library RefusalReason {
    uint8 internal constant NONE = 0;
    uint8 internal constant RULE_NOT_FOUND = 1;
    uint8 internal constant RULE_CANCELLED = 2;
    uint8 internal constant RULE_PAUSED = 3;
    uint8 internal constant RULE_EXPIRED = 4;
    uint8 internal constant REPLAYED_TRIGGER = 5;
    uint8 internal constant RUN_LIMIT = 6;
    uint8 internal constant PER_RUN_CAP = 7;
    uint8 internal constant DAILY_CAP = 8;
    uint8 internal constant INSUFFICIENT_ALLOWANCE = 9;
    uint8 internal constant INSUFFICIENT_BALANCE = 10;
    uint8 internal constant TRANSFER_FAILED = 11;
    uint8 internal constant AMOUNT_ZERO = 12;
    uint8 internal constant WRONG_ENTRY = 13;
}

uint256 constant REACTIVE_IGNORE_TOPIC = 0xa65f96fc951c35ead38878e0f0b7a3c744a6f5ccc1476b313353ce31712313ad;

struct RuleInput {
    uint8 triggerKind;
    uint256 triggerChainId;
    address triggerToken;
    uint256 minAmount;
    uint64 everySeconds;
    uint8 actionKind;
    address actionToken;
    address recipient;
    uint256 amount;
    uint16 percentBps;
    uint256 perRun;
    uint256 perDay;
    uint64 expiresAt;
    uint32 maxRuns;
}

struct Rule {
    address owner;
    uint8 triggerKind;
    uint8 actionKind;
    bool paused;
    bool cancelled;
    uint16 percentBps;
    uint32 maxRuns;
    address actionToken;
    uint64 expiresAt;
    uint32 runs;
    address recipient;
    uint64 dayIndex;
    uint256 amount;
    uint256 perRun;
    uint256 perDay;
    uint256 spentInDay;
    bytes32 subscriptionKey;
}

struct RuleTrigger {
    address triggerContract;
    uint64 triggerChainId;
    uint64 everySeconds;
    uint64 createdAt;
    uint256 minAmount;
}

struct RuleView {
    address owner;
    uint8 triggerKind;
    uint8 actionKind;
    bool paused;
    bool cancelled;
    uint16 percentBps;
    uint32 maxRuns;
    address actionToken;
    uint64 expiresAt;
    uint32 runs;
    address recipient;
    uint64 dayIndex;
    uint256 amount;
    uint256 perRun;
    uint256 perDay;
    uint256 spentInDay;
    bytes32 subscriptionKey;
    uint256 triggerChainId;
    address triggerContract;
    uint256 minAmount;
    uint64 everySeconds;
    uint64 firstRunAt;
    uint64 createdAt;
}

struct TriggerTokenConfig {
    uint256 chainId;
    address token;
    address actionEquivalent;
    uint8 triggerDecimals;
}
