// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { REACTIVE_IGNORE_TOPIC, Rule, RuleInput, TriggerKind } from "./AlkawariTypes.sol";
import { ExecutorChecks } from "./ExecutorChecks.sol";

abstract contract ExecutorRuleBook is ExecutorChecks {
    error RuleNotFound();
    error NotRuleOwner();
    error RuleIsCancelled();
    error RuleStateUnchanged();

    uint256 public ruleCount;
    mapping(bytes32 subscriptionKey => uint256 activeRules) public activeOnSubscription;
    mapping(address owner => uint256 activeScheduleRules) public activeSchedulesByOwner;
    mapping(uint256 ruleId => Rule) internal _rules;

    /// @notice Store a capped rule owned by the caller; reverts on any input the product does not allow.
    function createRule(RuleInput calldata input_) external returns (uint256 ruleId_) {
        bytes32 subscriptionKey = _checkTrigger(input_);
        _checkAction(input_);
        _checkLimits(input_);
        _checkLoop(input_);
        _reserveCapacity(subscriptionKey, input_.triggerKind);
        ruleId_ = ++ruleCount;
        _store(ruleId_, input_, subscriptionKey);
        _emitCreated(ruleId_, input_);
    }

    /// @notice Pause a live rule; triggers are refused with RULE_PAUSED until resumed.
    function pauseRule(uint256 ruleId_) external {
        Rule storage rule = _ownedLiveRule(ruleId_);
        if (rule.paused) revert RuleStateUnchanged();
        rule.paused = true;
        emit RulePaused(ruleId_);
    }

    /// @notice Resume a paused rule.
    function resumeRule(uint256 ruleId_) external {
        Rule storage rule = _ownedLiveRule(ruleId_);
        if (!rule.paused) revert RuleStateUnchanged();
        rule.paused = false;
        emit RuleResumed(ruleId_);
    }

    /// @notice Cancel a rule for good. The owner can always cancel; anyone can cancel an expired or exhausted rule.
    function cancelRule(uint256 ruleId_) external {
        Rule storage rule = _rules[ruleId_];
        if (rule.owner == address(0)) revert RuleNotFound();
        if (rule.cancelled) revert RuleIsCancelled();
        if (msg.sender != rule.owner && !_isFinished(rule)) revert NotRuleOwner();
        rule.cancelled = true;
        activeOnSubscription[rule.subscriptionKey] -= 1;
        if (rule.triggerKind == TriggerKind.SCHEDULE) activeSchedulesByOwner[rule.owner] -= 1;
        emit RuleCancelled(ruleId_);
    }

    /// @notice Read a stored rule; owner is zero when the rule does not exist.
    function getRule(uint256 ruleId_) external view returns (Rule memory) {
        return _rules[ruleId_];
    }

    function _ownedLiveRule(uint256 ruleId_) private view returns (Rule storage rule_) {
        rule_ = _rules[ruleId_];
        if (rule_.owner == address(0)) revert RuleNotFound();
        if (rule_.owner != msg.sender) revert NotRuleOwner();
        if (rule_.cancelled) revert RuleIsCancelled();
    }

    function _isFinished(Rule storage rule_) private view returns (bool) {
        return block.timestamp >= rule_.expiresAt || (rule_.maxRuns != 0 && rule_.runs >= rule_.maxRuns);
    }

    function _reserveCapacity(bytes32 subscriptionKey_, uint8 triggerKind_) private {
        bool isSchedule = triggerKind_ == TriggerKind.SCHEDULE;
        uint256 cap = isSchedule ? maxScheduleRules : maxRulesPerSubscription;
        if (activeOnSubscription[subscriptionKey_] >= cap) revert CapacityReached();
        activeOnSubscription[subscriptionKey_] += 1;
        if (!isSchedule) return;
        if (activeSchedulesByOwner[msg.sender] >= maxScheduleRulesPerOwner) revert CapacityReached();
        activeSchedulesByOwner[msg.sender] += 1;
    }

    function _store(uint256 ruleId_, RuleInput calldata input_, bytes32 subscriptionKey_) private {
        Rule storage rule = _rules[ruleId_];
        rule.owner = msg.sender;
        rule.triggerKind = input_.triggerKind;
        rule.actionKind = input_.actionKind;
        rule.percentBps = input_.percentBps;
        rule.maxRuns = input_.maxRuns;
        rule.actionToken = input_.actionToken;
        rule.expiresAt = input_.expiresAt;
        rule.recipient = input_.recipient;
        rule.amount = input_.amount;
        rule.perRun = input_.perRun;
        rule.perDay = input_.perDay;
        rule.subscriptionKey = subscriptionKey_;
    }

    function _emitCreated(uint256 ruleId_, RuleInput calldata input_) private {
        bool isSchedule = input_.triggerKind == TriggerKind.SCHEDULE;
        emit RuleCreated(
            ruleId_,
            msg.sender,
            input_.triggerKind,
            input_.triggerChainId,
            input_.triggerToken,
            isSchedule ? 0 : REACTIVE_IGNORE_TOPIC,
            isSchedule ? 0 : uint256(uint160(msg.sender)),
            input_.minAmount,
            input_.everySeconds,
            isSchedule ? uint64(block.timestamp) + input_.everySeconds : 0,
            input_.expiresAt
        );
    }
}
