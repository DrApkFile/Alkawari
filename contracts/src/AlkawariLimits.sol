// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

enum Environment {
    Testnet,
    Mainnet
}

struct LimitValues {
    uint256 productMaxPerDayWholeTokens;
    uint256 minScheduleSeconds;
    uint256 maxRulesPerSubscription;
    uint256 maxExecutors;
    uint256 engineRulesPerSubscription;
    uint256 maxScheduleRules;
    uint256 engineScheduleRules;
    uint256 maxScheduleRulesPerOwner;
    uint256 maxScheduleExpiryDays;
    uint256 maxWatchRulesPerOwner;
}

library AlkawariLimits {
    uint256 internal constant TESTNET_DEFAULT_PER_RUN = 100;
    uint256 internal constant TESTNET_DEFAULT_PER_DAY = 200;
    uint256 internal constant TESTNET_PRODUCT_MAX_PER_DAY = 1000;
    uint256 internal constant TESTNET_DEFAULT_EXPIRY_DAYS = 30;
    uint256 internal constant TESTNET_MIN_SCHEDULE_SECONDS = 120;
    uint256 internal constant TESTNET_MAX_RULES_PER_SUBSCRIPTION = 8;
    uint256 internal constant TESTNET_MAX_EXECUTORS = 2;
    uint256 internal constant TESTNET_ENGINE_RULES_PER_SUBSCRIPTION =
        TESTNET_MAX_RULES_PER_SUBSCRIPTION * TESTNET_MAX_EXECUTORS;
    uint256 internal constant TESTNET_MAX_SCHEDULE_RULES = 8;
    uint256 internal constant TESTNET_ENGINE_SCHEDULE_RULES = TESTNET_MAX_SCHEDULE_RULES * TESTNET_MAX_EXECUTORS;
    uint256 internal constant TESTNET_MAX_SCHEDULE_RULES_PER_OWNER = 2;
    uint256 internal constant TESTNET_MAX_SCHEDULE_EXPIRY_DAYS = 7;
    uint256 internal constant TESTNET_MAX_WATCH_RULES_PER_OWNER = 4;

    uint256 internal constant MAINNET_DEFAULT_PER_RUN = 5;
    uint256 internal constant MAINNET_DEFAULT_PER_DAY = 10;
    uint256 internal constant MAINNET_PRODUCT_MAX_PER_DAY = 25;
    uint256 internal constant MAINNET_DEFAULT_EXPIRY_DAYS = 14;
    uint256 internal constant MAINNET_MIN_SCHEDULE_SECONDS = 3600;
    uint256 internal constant MAINNET_MAX_RULES_PER_SUBSCRIPTION = 8;
    uint256 internal constant MAINNET_MAX_EXECUTORS = 2;
    uint256 internal constant MAINNET_ENGINE_RULES_PER_SUBSCRIPTION =
        MAINNET_MAX_RULES_PER_SUBSCRIPTION * MAINNET_MAX_EXECUTORS;
    uint256 internal constant MAINNET_MAX_SCHEDULE_RULES = 8;
    uint256 internal constant MAINNET_ENGINE_SCHEDULE_RULES = MAINNET_MAX_SCHEDULE_RULES * MAINNET_MAX_EXECUTORS;
    uint256 internal constant MAINNET_MAX_SCHEDULE_RULES_PER_OWNER = 2;
    uint256 internal constant MAINNET_MAX_SCHEDULE_EXPIRY_DAYS = 14;
    uint256 internal constant MAINNET_MAX_WATCH_RULES_PER_OWNER = 4;

    uint64 internal constant CALLBACK_GAS_LIMIT = 1_000_000;
    uint256 internal constant MAX_EXPIRED_DROPS_PER_REACT = 4;
    uint256 internal constant BPS_DENOMINATOR = 10_000;

    function forEnvironment(Environment env_) internal pure returns (LimitValues memory) {
        if (env_ == Environment.Mainnet) {
            return LimitValues({
                productMaxPerDayWholeTokens: MAINNET_PRODUCT_MAX_PER_DAY,
                minScheduleSeconds: MAINNET_MIN_SCHEDULE_SECONDS,
                maxRulesPerSubscription: MAINNET_MAX_RULES_PER_SUBSCRIPTION,
                maxExecutors: MAINNET_MAX_EXECUTORS,
                engineRulesPerSubscription: MAINNET_ENGINE_RULES_PER_SUBSCRIPTION,
                maxScheduleRules: MAINNET_MAX_SCHEDULE_RULES,
                engineScheduleRules: MAINNET_ENGINE_SCHEDULE_RULES,
                maxScheduleRulesPerOwner: MAINNET_MAX_SCHEDULE_RULES_PER_OWNER,
                maxScheduleExpiryDays: MAINNET_MAX_SCHEDULE_EXPIRY_DAYS,
                maxWatchRulesPerOwner: MAINNET_MAX_WATCH_RULES_PER_OWNER
            });
        }
        return LimitValues({
            productMaxPerDayWholeTokens: TESTNET_PRODUCT_MAX_PER_DAY,
            minScheduleSeconds: TESTNET_MIN_SCHEDULE_SECONDS,
            maxRulesPerSubscription: TESTNET_MAX_RULES_PER_SUBSCRIPTION,
            maxExecutors: TESTNET_MAX_EXECUTORS,
            engineRulesPerSubscription: TESTNET_ENGINE_RULES_PER_SUBSCRIPTION,
            maxScheduleRules: TESTNET_MAX_SCHEDULE_RULES,
            engineScheduleRules: TESTNET_ENGINE_SCHEDULE_RULES,
            maxScheduleRulesPerOwner: TESTNET_MAX_SCHEDULE_RULES_PER_OWNER,
            maxScheduleExpiryDays: TESTNET_MAX_SCHEDULE_EXPIRY_DAYS,
            maxWatchRulesPerOwner: TESTNET_MAX_WATCH_RULES_PER_OWNER
        });
    }
}
