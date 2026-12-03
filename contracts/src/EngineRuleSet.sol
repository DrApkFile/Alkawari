// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { TriggerKind } from "./AlkawariTypes.sol";
import { EngineRefs } from "./EngineRefs.sol";

abstract contract EngineRuleSet is EngineRefs {
    uint256 internal constant RULE_CREATED_DATA_LENGTH = 288;

    function _register(uint256 chainId_, address executor_, uint256 ruleId_, RuleCreatedData memory data_) internal {
        bytes32 refId = _refId(chainId_, executor_, ruleId_);
        if (_locations[refId].indexPlusOne != 0) return;
        SubscriptionChange memory opened;
        bool added = false;
        if (data_.expiresAt <= block.timestamp) {
            added = false;
        } else if (_isTriggerRefKind(data_.triggerKind)) {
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
        SYSTEM.subscribe(opened.chainId, opened.contractAddress, opened.topic0, opened.topic1, opened.topic2, REACTIVE_IGNORE);
    }

    function _unregister(uint256 chainId_, address executor_, uint256 ruleId_) internal {
        bytes32 refId = _refId(chainId_, executor_, ruleId_);
        Location memory location = _locations[refId];
        if (location.indexPlusOne == 0) return;
        delete _locations[refId];
        SubscriptionChange memory closed = location.kind == TriggerKind.SCHEDULE
            ? _removeScheduleRef(location.indexPlusOne - 1)
            : _removeTriggerRef(location.subscriptionKey, location.indexPlusOne - 1);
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
            closed_.chainId, closed_.contractAddress, closed_.topic0, closed_.topic1, closed_.topic2, REACTIVE_IGNORE
        );
    }
}
