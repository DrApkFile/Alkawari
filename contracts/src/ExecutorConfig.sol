// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { AbstractCallback } from "@reactive/src/base/AbstractCallback.sol";
import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { AlkawariLimits, Environment, LimitValues } from "./AlkawariLimits.sol";
import { TriggerTokenConfig } from "./AlkawariTypes.sol";
import { IAlkawariExecutorEvents, IERC20Minimal } from "./IAlkawari.sol";

abstract contract ExecutorConfig is AbstractCallback, IAlkawariExecutorEvents {
    error TokenNotAllowed();
    error RecipientInvalid();
    error LimitAboveMax();
    error LimitInvalid();
    error PercentInvalid();
    error ScheduleTooFrequent();
    error LoopRisk();
    error CapacityReached();
    error TriggerInvalid();
    error ActionInvalid();
    error IncompatibleBlocks();
    error AmountInvalid();
    error ExpiryInvalid();

    uint256 public immutable productMaxPerDayWholeTokens;
    uint256 public immutable minScheduleSeconds;
    uint256 public immutable maxRulesPerSubscription;
    uint256 public immutable maxScheduleRules;
    uint256 public immutable maxScheduleRulesPerOwner;
    uint256 public immutable maxScheduleExpirySeconds;

    mapping(address token => uint256 unit) public tokenUnit;
    mapping(uint256 chainId => mapping(address token => address actionToken)) public triggerEquivalent;

    constructor(
        IPayable callbackProxy_,
        address engine_,
        Environment env_,
        address[] memory actionTokens_,
        TriggerTokenConfig[] memory triggerTokens_
    ) AbstractCallback(callbackProxy_, engine_) {
        LimitValues memory limits = AlkawariLimits.forEnvironment(env_);
        productMaxPerDayWholeTokens = limits.productMaxPerDayWholeTokens;
        minScheduleSeconds = limits.minScheduleSeconds;
        maxRulesPerSubscription = limits.maxRulesPerSubscription;
        maxScheduleRules = limits.maxScheduleRules;
        maxScheduleRulesPerOwner = limits.maxScheduleRulesPerOwner;
        maxScheduleExpirySeconds = limits.maxScheduleExpiryDays * 1 days;
        for (uint256 i; i < actionTokens_.length; ++i) {
            tokenUnit[actionTokens_[i]] = 10 ** IERC20Minimal(actionTokens_[i]).decimals();
        }
        for (uint256 i; i < triggerTokens_.length; ++i) {
            TriggerTokenConfig memory config = triggerTokens_[i];
            if (tokenUnit[config.actionEquivalent] == 0 || config.token == address(0) || config.chainId == 0) {
                revert TokenNotAllowed();
            }
            triggerEquivalent[config.chainId][config.token] = config.actionEquivalent;
        }
    }
}
