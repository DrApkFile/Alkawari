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
    }

    uint256 internal constant RULE_CREATED_DATA_LENGTH = 256;

    function _register(uint256 chainId_, address executor_, uint256 ruleId_, RuleCreatedData memory data_) internal {
        bytes32 refId = _refId(chainId_, executor_, ruleId_);
        if (_locations[refId].indexPlusOne != 0) return;
        uint8 kind = data_.triggerKind <= type(uint8).max ? uint8(data_.triggerKind) : 0;
        bool added = false;
        if (kind == TriggerKind.TOKEN_RECEIVED) added = _addTriggerRef(refId, chainId_, executor_, ruleId_, data_);
        if (kind == TriggerKind.SCHEDULE) added = _addScheduleRef(refId, chainId_, executor_, ruleId_, data_);
        if (added) {
            emit RuleRegistered(chainId_, executor_, ruleId_, kind);
        } else {
            emit RuleNotRegistered(chainId_, executor_, ruleId_, kind);
        }
    }

    function _unregister(uint256 chainId_, address executor_, uint256 ruleId_) internal {
        bytes32 refId = _refId(chainId_, executor_, ruleId_);
        Location memory location = _locations[refId];
        if (location.indexPlusOne == 0) return;
        delete _locations[refId];
        if (location.kind == TriggerKind.TOKEN_RECEIVED) {
            _removeTriggerRef(location.subscriptionKey, location.indexPlusOne - 1);
        } else {
            _removeScheduleRef(location.indexPlusOne - 1);
        }
        emit RuleUnregistered(chainId_, executor_, ruleId_);
    }

    function _addTriggerRef(
        bytes32 refId_,
        uint256 chainId_,
        address executor_,
        uint256 ruleId_,
        RuleCreatedData memory data_
    ) private returns (bool) {
        if (data_.triggerChainId == 0 || data_.triggerContract == 0 || data_.triggerContract > type(uint160).max) {
            return false;
        }
        if (data_.topic2 == 0 || data_.topic2 > type(uint160).max) return false;
        address token = address(uint160(data_.triggerContract));
        bytes32 key = subscriptionKeyFor(data_.triggerChainId, token, data_.topic2);
        TriggerSubscription storage sub = _subscriptions[key];
        uint256 size = sub.refs.length;
        if (size >= maxRulesPerSubscription) return false;
        if (size == 0) {
            sub.chainId = data_.triggerChainId;
            sub.token = token;
            sub.ownerTopic = data_.topic2;
            SYSTEM.subscribe(data_.triggerChainId, token, TRANSFER_TOPIC0, REACTIVE_IGNORE, data_.topic2, REACTIVE_IGNORE);
            emit SubscriptionChanged(key, true);
        }
        sub.refs.push(RuleRef({ chainId: chainId_, executor: executor_, ruleId: ruleId_, minAmount: data_.minAmount }));
        _locations[refId_] = Location({ kind: TriggerKind.TOKEN_RECEIVED, indexPlusOne: uint32(size + 1), subscriptionKey: key });
        return true;
    }

    function _addScheduleRef(
        bytes32 refId_,
        uint256 chainId_,
        address executor_,
        uint256 ruleId_,
        RuleCreatedData memory data_
    ) private returns (bool) {
        uint256 size = _schedules.length;
        if (size >= maxScheduleRules) return false;
        if (data_.everySeconds == 0 || data_.everySeconds > type(uint64).max) return false;
        if (data_.firstRunAt > type(uint64).max) return false;
        if (size == 0) {
            SYSTEM.subscribe(block.chainid, CRON_EMITTER, cronTopic0, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
            emit SubscriptionChanged(CRON_SUBSCRIPTION, true);
        }
        _schedules.push(
            ScheduleRef({
                chainId: chainId_,
                executor: executor_,
                everySeconds: uint64(data_.everySeconds),
                nextRunAt: uint64(data_.firstRunAt),
                ruleId: ruleId_
            })
        );
        _locations[refId_] = Location({ kind: TriggerKind.SCHEDULE, indexPlusOne: uint32(size + 1), subscriptionKey: CRON_SUBSCRIPTION });
        return true;
    }

    function _removeTriggerRef(bytes32 key_, uint256 index_) private {
        TriggerSubscription storage sub = _subscriptions[key_];
        uint256 last = sub.refs.length - 1;
        if (index_ != last) {
            RuleRef memory moved = sub.refs[last];
            sub.refs[index_] = moved;
            _locations[_refId(moved.chainId, moved.executor, moved.ruleId)].indexPlusOne = uint32(index_ + 1);
        }
        sub.refs.pop();
        if (last != 0) return;
        SYSTEM.unsubscribe(sub.chainId, sub.token, TRANSFER_TOPIC0, REACTIVE_IGNORE, sub.ownerTopic, REACTIVE_IGNORE);
        delete _subscriptions[key_];
        emit SubscriptionChanged(key_, false);
    }

    function _removeScheduleRef(uint256 index_) private {
        uint256 last = _schedules.length - 1;
        if (index_ != last) {
            ScheduleRef memory moved = _schedules[last];
            _schedules[index_] = moved;
            _locations[_refId(moved.chainId, moved.executor, moved.ruleId)].indexPlusOne = uint32(index_ + 1);
        }
        _schedules.pop();
        if (last != 0) return;
        SYSTEM.unsubscribe(block.chainid, CRON_EMITTER, cronTopic0, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
        emit SubscriptionChanged(CRON_SUBSCRIPTION, false);
    }
}
