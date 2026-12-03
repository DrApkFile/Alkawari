// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { REACTIVE_IGNORE_TOPIC, Rule, RuleInput, RuleTrigger, RuleView, TriggerKind } from "./AlkawariTypes.sol";
import { ExecutorChecks } from "./ExecutorChecks.sol";

abstract contract ExecutorRuleBook is ExecutorChecks {
    error RuleNotFound();
    error NotRuleOwner();
    error RuleIsCancelled();
    error RuleStateUnchanged();

    uint256 public ruleCount;
    mapping(bytes32 subscriptionKey => uint256 activeRules) public activeOnSubscription;
    mapping(address owner => uint256 activeScheduleRules) public activeSchedulesByOwner;
    mapping(address owner => uint256 activeWatchRules) public activeWatchesByOwner;
    mapping(uint256 ruleId => Rule) internal _rules;
    mapping(uint256 ruleId => RuleTrigger) internal _triggers;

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
        if (_isWatch(rule.triggerKind)) activeWatchesByOwner[rule.owner] -= 1;
        emit RuleCancelled(ruleId_);
    }

    /// @notice Read a stored rule with its trigger and provenance; owner is zero when the rule does not exist.
    function getRule(uint256 ruleId_) external view returns (RuleView memory view_) {
        Rule storage rule = _rules[ruleId_];
        view_.owner = rule.owner;
        view_.triggerKind = rule.triggerKind;
        view_.actionKind = rule.actionKind;
        view_.paused = rule.paused;
        view_.cancelled = rule.cancelled;
        view_.percentBps = rule.percentBps;
        view_.maxRuns = rule.maxRuns;
        view_.actionToken = rule.actionToken;
        view_.expiresAt = rule.expiresAt;
        view_.runs = rule.runs;
        view_.recipient = rule.recipient;
        view_.dayIndex = rule.dayIndex;
        view_.amount = rule.amount;
        view_.perRun = rule.perRun;
        view_.perDay = rule.perDay;
        view_.spentInDay = rule.spentInDay;
        view_.subscriptionKey = rule.subscriptionKey;
        _readTrigger(view_, _triggers[ruleId_]);
    }

    function _ownedLiveRule(uint256 ruleId_) private view returns (Rule storage rule_) {
        rule_ = _rules[ruleId_];
        if (rule_.owner == address(0)) revert RuleNotFound();
        if (rule_.owner != msg.sender) revert NotRuleOwner();
        if (rule_.cancelled) revert RuleIsCancelled();
    }

    function _readTrigger(RuleView memory view_, RuleTrigger storage trigger_) private view {
        view_.triggerChainId = trigger_.triggerChainId;
        view_.triggerContract = trigger_.triggerContract;
        view_.minAmount = trigger_.minAmount;
        view_.everySeconds = trigger_.everySeconds;
        view_.createdAt = trigger_.createdAt;
        if (view_.triggerKind == TriggerKind.SCHEDULE) view_.firstRunAt = trigger_.createdAt + trigger_.everySeconds;
    }

    function _isFinished(Rule storage rule_) private view returns (bool) {
        return block.timestamp >= rule_.expiresAt || (rule_.maxRuns != 0 && rule_.runs >= rule_.maxRuns);
    }

    function _reserveCapacity(bytes32 subscriptionKey_, uint8 triggerKind_) private {
        bool isSchedule = triggerKind_ == TriggerKind.SCHEDULE;
        uint256 cap = isSchedule ? maxScheduleRules : maxRulesPerSubscription;
        if (activeOnSubscription[subscriptionKey_] >= cap) revert CapacityReached();
        activeOnSubscription[subscriptionKey_] += 1;
        if (_isWatch(triggerKind_)) {
            if (activeWatchesByOwner[msg.sender] >= maxWatchRulesPerOwner) revert CapacityReached();
            activeWatchesByOwner[msg.sender] += 1;
        }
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
        _triggers[ruleId_] = RuleTrigger({
            triggerContract: input_.triggerToken,
            triggerChainId: uint64(input_.triggerChainId),
            everySeconds: input_.everySeconds,
            createdAt: uint64(block.timestamp),
            minAmount: input_.minAmount
        });
    }

    function _emitCreated(uint256 ruleId_, RuleInput calldata input_) private {
        bool isSchedule = input_.triggerKind == TriggerKind.SCHEDULE;
        (uint256 topic1, uint256 topic2) = _ownerTopics(input_.triggerKind);
        emit RuleCreated(
            ruleId_,
            msg.sender,
            input_.triggerKind,
            input_.triggerChainId,
            input_.triggerToken,
            topic1,
            topic2,
            input_.minAmount,
            input_.everySeconds,
            isSchedule ? uint64(block.timestamp) + input_.everySeconds : 0,
            input_.expiresAt
        );
    }

    function _ownerTopics(uint8 triggerKind_) private view returns (uint256 topic1_, uint256 topic2_) {
        uint256 ownerTopic = uint256(uint160(msg.sender));
        if (triggerKind_ == TriggerKind.SCHEDULE) return (0, 0);
        if (_isWatch(triggerKind_)) return (ownerTopic, REACTIVE_IGNORE_TOPIC);
        return (REACTIVE_IGNORE_TOPIC, ownerTopic);
    }
}
