// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { TriggerKind } from "./AlkawariTypes.sol";
import { EngineRegistry } from "./EngineRegistry.sol";

abstract contract EngineRuleSet is EngineRegistry {
    struct RuleCreatedData {
        uint256 triggerKind;
        uint256 triggerChainId;
        uint256 triggerContract;
        uint256 topic1;
        uint256 topic2;
        uint256 minAmount;
        uint256 everySeconds;
        uint256 firstRunAt;
        uint256 expiresAt;
    }

    struct SubscriptionChange {
        bool changed;
        uint256 chainId;
        address contractAddress;
        uint256 topic0;
        uint256 topic2;
        bytes32 subscriptionKey;
    }

    uint256 internal constant RULE_CREATED_DATA_LENGTH = 288;
    uint256 internal constant MAX_SCHEDULE_SECONDS = type(uint64).max;

    function _register(uint256 chainId_, address executor_, uint256 ruleId_, RuleCreatedData memory data_) internal {
        bytes32 refId = _refId(chainId_, executor_, ruleId_);
        if (_locations[refId].indexPlusOne != 0) return;
        SubscriptionChange memory opened;
        bool added = false;
        if (data_.expiresAt <= block.timestamp) {
            added = false;
        } else if (data_.triggerKind == TriggerKind.TOKEN_RECEIVED) {
            (added, opened) = _addTriggerRef(refId, chainId_, executor_, ruleId_, data_);
        } else if (data_.triggerKind == TriggerKind.SCHEDULE) {
            (added, opened) = _addScheduleRef(refId, chainId_, executor_, ruleId_, data_);
        }
        if (!added) {
            emit RuleNotRegistered(chainId_, executor_, ruleId_, data_.triggerKind);
            return;
        }
        emit RuleRegistered(chainId_, executor_, ruleId_, data_.triggerKind);
        if (!opened.changed) return;
        emit SubscriptionChanged(opened.subscriptionKey, true);
        SYSTEM.subscribe(
            opened.chainId, opened.contractAddress, opened.topic0, REACTIVE_IGNORE, opened.topic2, REACTIVE_IGNORE
        );
    }

    function _unregister(uint256 chainId_, address executor_, uint256 ruleId_) internal {
        bytes32 refId = _refId(chainId_, executor_, ruleId_);
        Location memory location = _locations[refId];
        if (location.indexPlusOne == 0) return;
        delete _locations[refId];
        SubscriptionChange memory closed = location.kind == TriggerKind.TOKEN_RECEIVED
            ? _removeTriggerRef(location.subscriptionKey, location.indexPlusOne - 1)
            : _removeScheduleRef(location.indexPlusOne - 1);
        emit RuleUnregistered(chainId_, executor_, ruleId_);
        _closeSubscription(closed);
    }

    function _dropExpiredTriggerRef(bytes32 key_, uint256 index_) internal returns (SubscriptionChange memory) {
        RuleRef memory ref = _subscriptions[key_].refs[index_];
        delete _locations[_refId(ref.chainId, ref.executor, ref.ruleId)];
        emit RuleUnregistered(ref.chainId, ref.executor, ref.ruleId);
        return _removeTriggerRef(key_, index_);
    }

    function _dropExpiredScheduleRef(uint256 index_) internal returns (SubscriptionChange memory) {
        ScheduleRef memory ref = _schedules[index_];
        delete _locations[_refId(ref.chainId, ref.executor, ref.ruleId)];
        emit RuleUnregistered(ref.chainId, ref.executor, ref.ruleId);
        return _removeScheduleRef(index_);
    }

    function _closeSubscription(SubscriptionChange memory closed_) internal {
        if (!closed_.changed) return;
        emit SubscriptionChanged(closed_.subscriptionKey, false);
        SYSTEM.unsubscribe(
            closed_.chainId, closed_.contractAddress, closed_.topic0, REACTIVE_IGNORE, closed_.topic2, REACTIVE_IGNORE
        );
    }

    function _addTriggerRef(
        bytes32 refId_,
        uint256 chainId_,
        address executor_,
        uint256 ruleId_,
        RuleCreatedData memory data_
    ) private returns (bool added_, SubscriptionChange memory opened_) {
        if (data_.triggerChainId == 0 || data_.triggerContract == 0 || data_.triggerContract > type(uint160).max) {
            return (false, opened_);
        }
        if (data_.topic2 == 0 || data_.topic2 > type(uint160).max) return (false, opened_);
        address token = address(uint160(data_.triggerContract));
        bytes32 key = subscriptionKeyFor(data_.triggerChainId, token, data_.topic2);
        TriggerSubscription storage sub = _subscriptions[key];
        uint256 size = sub.refs.length;
        if (size >= engineRulesPerSubscription) return (false, opened_);
        if (size == 0) {
            sub.chainId = data_.triggerChainId;
            sub.token = token;
            sub.ownerTopic = data_.topic2;
            opened_ = SubscriptionChange(true, data_.triggerChainId, token, TRANSFER_TOPIC0, data_.topic2, key);
        }
        sub.refs.push(
            RuleRef({
                chainId: chainId_,
                executor: executor_,
                ruleId: ruleId_,
                minAmount: data_.minAmount,
                expiresAt: data_.expiresAt
            })
        );
        _locations[refId_] = Location({ kind: TriggerKind.TOKEN_RECEIVED, indexPlusOne: uint32(size + 1), subscriptionKey: key });
        return (true, opened_);
    }

    function _addScheduleRef(
        bytes32 refId_,
        uint256 chainId_,
        address executor_,
        uint256 ruleId_,
        RuleCreatedData memory data_
    ) private returns (bool added_, SubscriptionChange memory opened_) {
        uint256 size = _schedules.length;
        if (size >= engineScheduleRules) return (false, opened_);
        if (data_.everySeconds == 0 || data_.everySeconds > MAX_SCHEDULE_SECONDS) return (false, opened_);
        if (data_.firstRunAt > MAX_SCHEDULE_SECONDS) return (false, opened_);
        if (size == 0) opened_ = _cronSubscription();
        _schedules.push(
            ScheduleRef({
                chainId: chainId_,
                executor: executor_,
                everySeconds: data_.everySeconds,
                nextRunAt: data_.firstRunAt,
                ruleId: ruleId_,
                expiresAt: data_.expiresAt
            })
        );
        _locations[refId_] = Location({ kind: TriggerKind.SCHEDULE, indexPlusOne: uint32(size + 1), subscriptionKey: CRON_SUBSCRIPTION });
        return (true, opened_);
    }

    function _removeTriggerRef(bytes32 key_, uint256 index_) private returns (SubscriptionChange memory closed_) {
        TriggerSubscription storage sub = _subscriptions[key_];
        uint256 last = sub.refs.length - 1;
        if (index_ != last) {
            RuleRef memory moved = sub.refs[last];
            sub.refs[index_] = moved;
            _locations[_refId(moved.chainId, moved.executor, moved.ruleId)].indexPlusOne = uint32(index_ + 1);
        }
        sub.refs.pop();
        if (last != 0) return closed_;
        closed_ = SubscriptionChange(true, sub.chainId, sub.token, TRANSFER_TOPIC0, sub.ownerTopic, key_);
        delete _subscriptions[key_];
    }

    function _removeScheduleRef(uint256 index_) private returns (SubscriptionChange memory closed_) {
        uint256 last = _schedules.length - 1;
        if (index_ != last) {
            ScheduleRef memory moved = _schedules[last];
            _schedules[index_] = moved;
            _locations[_refId(moved.chainId, moved.executor, moved.ruleId)].indexPlusOne = uint32(index_ + 1);
        }
        _schedules.pop();
        if (last == 0) closed_ = _cronSubscription();
    }

    function _cronSubscription() private view returns (SubscriptionChange memory) {
        return SubscriptionChange(true, block.chainid, CRON_EMITTER, cronTopic0, REACTIVE_IGNORE, CRON_SUBSCRIPTION);
    }
}
