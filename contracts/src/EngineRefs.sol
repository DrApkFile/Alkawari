// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { TriggerKind } from "./AlkawariTypes.sol";
import { EngineRegistry } from "./EngineRegistry.sol";

abstract contract EngineRefs is EngineRegistry {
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
        uint256 topic1;
        uint256 topic2;
        bytes32 subscriptionKey;
    }

    uint256 internal constant MAX_SCHEDULE_SECONDS = type(uint64).max;

    function _isTriggerRefKind(uint256 triggerKind_) internal pure returns (bool) {
        return triggerKind_ == TriggerKind.TOKEN_RECEIVED || triggerKind_ == TriggerKind.APPROVAL_GIVEN
            || triggerKind_ == TriggerKind.NFT_SENT;
    }

    function _addTriggerRef(
        bytes32 refId_,
        uint256 chainId_,
        address executor_,
        uint256 ruleId_,
        RuleCreatedData memory data_
    ) internal returns (bool added_, SubscriptionChange memory opened_) {
        if (data_.triggerChainId == 0 || data_.triggerContract == 0 || data_.triggerContract > type(uint160).max) {
            return (false, opened_);
        }
        SubscriptionChange memory filter = _triggerFilter(chainId_, data_);
        if (!filter.changed) return (false, opened_);
        TriggerSubscription storage sub = _subscriptions[filter.subscriptionKey];
        uint256 size = sub.refs.length;
        if (size >= engineRulesPerSubscription) return (false, opened_);
        if (size == 0) {
            sub.chainId = filter.chainId;
            sub.token = filter.contractAddress;
            sub.topic0 = filter.topic0;
            sub.topic1 = filter.topic1;
            sub.topic2 = filter.topic2;
            opened_ = filter;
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
        _locations[refId_] = Location({
            kind: uint8(data_.triggerKind),
            indexPlusOne: uint32(size + 1),
            subscriptionKey: filter.subscriptionKey
        });
        return (true, opened_);
    }

    function _addScheduleRef(
        bytes32 refId_,
        uint256 chainId_,
        address executor_,
        uint256 ruleId_,
        RuleCreatedData memory data_
    ) internal returns (bool added_, SubscriptionChange memory opened_) {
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

    function _removeTriggerRef(bytes32 key_, uint256 index_) internal returns (SubscriptionChange memory closed_) {
        TriggerSubscription storage sub = _subscriptions[key_];
        uint256 last = sub.refs.length - 1;
        if (index_ != last) {
            RuleRef memory moved = sub.refs[last];
            sub.refs[index_] = moved;
            _locations[_refId(moved.chainId, moved.executor, moved.ruleId)].indexPlusOne = uint32(index_ + 1);
        }
        sub.refs.pop();
        if (last != 0) return closed_;
        closed_ = SubscriptionChange(true, sub.chainId, sub.token, sub.topic0, sub.topic1, sub.topic2, key_);
        delete _subscriptions[key_];
    }

    function _removeScheduleRef(uint256 index_) internal returns (SubscriptionChange memory closed_) {
        uint256 last = _schedules.length - 1;
        if (index_ != last) {
            ScheduleRef memory moved = _schedules[last];
            _schedules[index_] = moved;
            _locations[_refId(moved.chainId, moved.executor, moved.ruleId)].indexPlusOne = uint32(index_ + 1);
        }
        _schedules.pop();
        if (last == 0) closed_ = _cronSubscription();
    }

    function _cronSubscription() internal view returns (SubscriptionChange memory) {
        return SubscriptionChange(
            true, block.chainid, CRON_EMITTER, cronTopic0, REACTIVE_IGNORE, REACTIVE_IGNORE, CRON_SUBSCRIPTION
        );
    }

    function _triggerFilter(uint256 chainId_, RuleCreatedData memory data_)
        private
        pure
        returns (SubscriptionChange memory filter_)
    {
        address token = address(uint160(data_.triggerContract));
        uint256 chain = data_.triggerChainId;
        if (data_.triggerKind == TriggerKind.TOKEN_RECEIVED) {
            if (data_.topic1 != REACTIVE_IGNORE || !_isAddressTopic(data_.topic2)) return filter_;
            return SubscriptionChange(
                true, chain, token, TRANSFER_TOPIC0, REACTIVE_IGNORE, data_.topic2, subscriptionKeyFor(chain, token, data_.topic2)
            );
        }
        if (chain != chainId_ || data_.topic2 != REACTIVE_IGNORE || !_isAddressTopic(data_.topic1)) return filter_;
        return SubscriptionChange(
            true,
            chain,
            token,
            data_.triggerKind == TriggerKind.NFT_SENT ? TRANSFER_TOPIC0 : APPROVAL_TOPIC0,
            data_.topic1,
            REACTIVE_IGNORE,
            watchKeyFor(data_.triggerKind, chain, token, data_.topic1)
        );
    }

    function _isAddressTopic(uint256 topic_) private pure returns (bool) {
        return topic_ != 0 && topic_ <= type(uint160).max;
    }
}
