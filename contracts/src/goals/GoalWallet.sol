// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {GoalState} from "./GoalState.sol";
import {AlkawariLimits} from "../AlkawariLimits.sol";
import {GoalPlanInput, GoalPolicy} from "./GoalTypes.sol";

abstract contract GoalWallet is GoalState {
    /// @notice Change only your policy; preserve today's spend and reject a stale policy version.
    function setWalletPolicy(uint256 perDay_, uint256 protectedBalance_, bool paused_, uint64 expectedVersion_)
        external
        idle
    {
        GoalPolicy storage policy = _policies[msg.sender];
        if (policy.version != expectedVersion_) revert GoalPolicyChanged(expectedVersion_, policy.version);
        _validatePolicy(perDay_, protectedBalance_);
        policy.perDay = perDay_;
        policy.protectedBalance = protectedBalance_;
        policy.paused = paused_;
        policy.version += 1;
        emit GoalPolicySet(msg.sender, perDay_, protectedBalance_, paused_, policy.version);
    }

    function _validatePolicy(uint256 perDay_, uint256 protectedBalance_) internal view {
        uint256 maximum = productMaxPerDayWholeTokens * tokenUnit[actionToken];
        if (
            perDay_ == 0 || perDay_ > maximum
                || protectedBalance_ > maximum * AlkawariLimits.TESTNET_DEFAULT_EXPIRY_DAYS
        ) revert LimitAboveMax();
    }

    function _acceptPolicy(GoalPlanInput calldata input_) internal {
        GoalPolicy storage policy = _policies[msg.sender];
        if (policy.version != input_.expectedPolicyVersion) {
            revert GoalPolicyChanged(input_.expectedPolicyVersion, policy.version);
        }
        _validatePolicy(input_.walletPerDay, input_.protectedBalance);
        if (policy.version != 0) {
            if (policy.perDay != input_.walletPerDay || policy.protectedBalance != input_.protectedBalance) {
                revert GoalPolicyMismatch();
            }
            return;
        }
        policy.perDay = input_.walletPerDay;
        policy.protectedBalance = input_.protectedBalance;
        policy.version = 1;
        emit GoalPolicySet(msg.sender, policy.perDay, policy.protectedBalance, false, policy.version);
    }
}
