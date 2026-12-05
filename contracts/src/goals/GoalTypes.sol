// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

uint256 constant GOAL_ITEM_CAPACITY = 4;

library GoalLimits {
    uint256 internal constant MAX_ITEMS = GOAL_ITEM_CAPACITY;
    uint256 internal constant MAX_LABEL_BYTES = 40;
    uint256 internal constant MAX_OWNER_PLANS = 4;
    uint256 internal constant MAX_INTERVAL_DAYS = 30;
}

enum GoalReason {
    NONE,
    PLAN_NOT_FOUND,
    CANCELLED,
    PAUSED,
    EXPIRED,
    REPLAYED_TRIGGER,
    WALLET_PAUSED,
    PLAN_DAILY_CAP,
    WALLET_DAILY_CAP,
    PROTECTED_BALANCE,
    INSUFFICIENT_ALLOWANCE,
    BILL_NEEDS_FULL_AMOUNT,
    NOTHING_DUE,
    TRANSFER_FAILED,
    AMOUNT_ZERO,
    GOALS_COMPLETE,
    TOKEN_READ_FAILED,
    TRIGGER_BUDGET_EXHAUSTED
}

struct GoalItemInput {
    string label;
    address recipient;
    uint256 target;
    uint64 intervalSeconds;
}

struct GoalItem {
    string label;
    address recipient;
    uint256 target;
    uint64 intervalSeconds;
    uint64 periodIndex;
    uint256 paidInPeriod;
    uint256 totalPaid;
}

struct GoalPolicy {
    uint256 perDay;
    uint256 protectedBalance;
    uint256 spentInDay;
    uint64 dayIndex;
    uint64 version;
    bool paused;
}

struct GoalPlanInput {
    uint8 triggerKind;
    uint64 triggerChainId;
    address triggerToken;
    uint256 minAmount;
    uint64 everySeconds;
    uint256 perRun;
    uint256 perDay;
    uint64 expiresAt;
    uint256 walletPerDay;
    uint256 protectedBalance;
    uint64 expectedPolicyVersion;
    bytes32 summaryHash;
}

struct GoalPlan {
    address owner;
    GoalPlanInput terms;
    uint64 createdAt;
    uint64 dayIndex;
    uint256 spentInDay;
    uint256 totalPaid;
    uint256 runs;
    bytes32 subscriptionKey;
    bool paused;
    bool cancelled;
    bool completed;
}

struct GoalAllocation {
    uint256[GOAL_ITEM_CAPACITY] amounts;
    uint256 total;
    uint8 stoppedAt;
    GoalReason reason;
}
