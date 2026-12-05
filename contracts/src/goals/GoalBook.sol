// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {AlkawariLimits} from "../AlkawariLimits.sol";
import {REACTIVE_IGNORE_TOPIC, TriggerKind} from "../AlkawariTypes.sol";
import {GoalWallet} from "./GoalWallet.sol";
import {GoalItem, GoalItemInput, GoalLimits, GoalPlan, GoalPlanInput} from "./GoalTypes.sol";

abstract contract GoalBook is GoalWallet {
    /// @notice Create fixed-priority bills and savings goals under the reviewed shared wallet policy.
    function createPlan(GoalPlanInput calldata input_, GoalItemInput[] calldata items_)
        external
        idle
        returns (uint256 planId_)
    {
        bytes32 key = _validate(input_, items_);
        _acceptPolicy(input_);
        if (
            activePlansByOwner[msg.sender] >= GoalLimits.MAX_OWNER_PLANS
                || activeOnSubscription[key] >= maxRulesPerSubscription
        ) revert CapacityReached();
        if (
            input_.triggerKind == TriggerKind.SCHEDULE
                && (activeSchedulesByOwner[msg.sender] >= maxScheduleRulesPerOwner
                    || activeOnSubscription[key] >= maxScheduleRules)
        ) revert CapacityReached();
        planId_ = ++ruleCount;
        GoalPlan storage plan = _plans[planId_];
        plan.owner = msg.sender;
        plan.terms = input_;
        plan.createdAt = uint64(block.timestamp);
        plan.subscriptionKey = key;
        activePlansByOwner[msg.sender] += 1;
        activeOnSubscription[key] += 1;
        if (input_.triggerKind == TriggerKind.SCHEDULE) activeSchedulesByOwner[msg.sender] += 1;
        for (uint256 i; i < items_.length; ++i) {
            GoalItemInput calldata item = items_[i];
            _items[planId_].push(GoalItem(item.label, item.recipient, item.target, item.intervalSeconds, 0, 0, 0));
        }
        emit GoalPlanCreated(planId_, msg.sender, input_.summaryHash);
        _emitCreated(planId_, input_);
    }

    /// @notice Pause or resume a plan you own without resetting targets or spending counters.
    function setPlanPaused(uint256 planId_, bool paused_) external idle {
        GoalPlan storage plan = _owned(planId_);
        if (plan.paused == paused_) revert GoalStateUnchanged();
        plan.paused = paused_;
        if (paused_) emit RulePaused(planId_);
        else emit RuleResumed(planId_);
    }

    /// @notice Cancel your plan; anyone can free an expired plan's capacity.
    function cancelPlan(uint256 planId_) external idle {
        GoalPlan storage plan = _plans[planId_];
        if (plan.owner == address(0)) revert GoalNotFound();
        if (plan.cancelled) revert GoalAlreadyStopped();
        if (msg.sender != plan.owner && block.timestamp < plan.terms.expiresAt) revert GoalNotOwner();
        _close(planId_, false);
    }

    function _owned(uint256 planId_) private view returns (GoalPlan storage plan_) {
        plan_ = _plans[planId_];
        if (plan_.owner == address(0)) revert GoalNotFound();
        if (plan_.owner != msg.sender) revert GoalNotOwner();
        if (plan_.cancelled) revert GoalAlreadyStopped();
    }

    function _validate(GoalPlanInput calldata input_, GoalItemInput[] calldata items_) private view returns (bytes32) {
        uint256 maximum = productMaxPerDayWholeTokens * tokenUnit[actionToken];
        if (input_.perRun == 0 || input_.perRun > input_.perDay || input_.perDay > maximum) revert LimitAboveMax();
        if (
            input_.expiresAt <= block.timestamp
                || input_.expiresAt > block.timestamp + AlkawariLimits.TESTNET_DEFAULT_EXPIRY_DAYS * 1 days
        ) revert ExpiryInvalid();
        if (input_.summaryHash == bytes32(0) || items_.length == 0 || items_.length > GoalLimits.MAX_ITEMS) {
            revert GoalInvalid();
        }
        _checkItems(items_, input_, maximum);
        if (input_.triggerKind == TriggerKind.TOKEN_RECEIVED) {
            if (input_.everySeconds != 0) revert TriggerInvalid();
            if (triggerEquivalent[input_.triggerChainId][input_.triggerToken] != actionToken) revert TokenNotAllowed();
            return keccak256(abi.encode(input_.triggerChainId, input_.triggerToken, msg.sender));
        }
        if (
            input_.triggerKind != TriggerKind.SCHEDULE || input_.triggerChainId != 0
                || input_.triggerToken != address(0) || input_.minAmount != 0
        ) revert TriggerInvalid();
        if (input_.everySeconds < minScheduleSeconds) revert ScheduleTooFrequent();
        if (
            input_.expiresAt > block.timestamp + maxScheduleExpirySeconds
                || input_.expiresAt <= block.timestamp + input_.everySeconds
        ) revert ExpiryInvalid();
        return keccak256("alkawari.goals.schedule");
    }

    function _checkItems(GoalItemInput[] calldata items_, GoalPlanInput calldata input_, uint256 maximum_)
        private
        view
    {
        bool sawSavings;
        for (uint256 i; i < items_.length; ++i) {
            GoalItemInput calldata item = items_[i];
            uint256 length = bytes(item.label).length;
            if (length == 0 || length > GoalLimits.MAX_LABEL_BYTES) revert GoalLabelInvalid();
            for (uint256 j; j < i; ++j) {
                if (keccak256(bytes(items_[j].label)) == keccak256(bytes(item.label))) revert GoalLabelInvalid();
            }
            if (
                item.recipient == address(0) || item.recipient == address(this) || item.recipient == actionToken
                    || item.recipient == msg.sender
            ) revert RecipientInvalid();
            if (item.target == 0 || item.target > maximum_ * GoalLimits.MAX_INTERVAL_DAYS) revert AmountInvalid();
            if (item.intervalSeconds == 0) {
                sawSavings = true;
                continue;
            }
            if (sawSavings) revert GoalPriorityInvalid();
            if (item.intervalSeconds % 1 days != 0 || item.intervalSeconds > GoalLimits.MAX_INTERVAL_DAYS * 1 days) {
                revert GoalInvalid();
            }
            if (item.target > input_.perRun || item.target > input_.walletPerDay) revert LimitAboveMax();
        }
    }

    function _emitCreated(uint256 planId_, GoalPlanInput calldata input_) private {
        bool schedule = input_.triggerKind == TriggerKind.SCHEDULE;
        emit RuleCreated(
            planId_,
            msg.sender,
            input_.triggerKind,
            input_.triggerChainId,
            input_.triggerToken,
            schedule ? 0 : REACTIVE_IGNORE_TOPIC,
            schedule ? 0 : uint256(uint160(msg.sender)),
            input_.minAmount,
            input_.everySeconds,
            schedule ? uint64(block.timestamp) + input_.everySeconds : 0,
            input_.expiresAt
        );
    }
}
