// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { ISystemContract } from "@reactive/src/interfaces/ISystemContract.sol";
import { AlkawariLimits } from "./AlkawariLimits.sol";
import { TriggerKind } from "./AlkawariTypes.sol";
import { IAlkawariCallback } from "./IAlkawari.sol";
import { EngineRuleSet } from "./EngineRuleSet.sol";

abstract contract EngineWatch is EngineRuleSet {
    struct WatchHit {
        uint256 kind;
        uint256 value;
        address counterparty;
        bytes32 triggerKey;
        bytes32 originTx;
    }

    function _onWatchLog(LogRecord calldata log_, WatchHit memory hit_) internal {
        if (hit_.kind == TriggerKind.APPROVAL_GIVEN && hit_.value == 0) return;
        bytes32 key = watchKeyFor(hit_.kind, log_.chainId, log_.contractAddress, log_.topic1);
        RuleRef[] storage refs = _subscriptions[key].refs;
        uint256 size = refs.length;
        if (size == 0) return;
        hit_.triggerKey = keccak256(abi.encode(log_.chainId, log_.txHash, log_.logIndex));
        hit_.originTx = bytes32(log_.txHash);
        SubscriptionChange memory closed;
        uint256 drops;
        for (uint256 i = size; i > 0; --i) {
            RuleRef storage ref = refs[i - 1];
            if (block.timestamp >= ref.expiresAt) {
                if (drops == AlkawariLimits.MAX_EXPIRED_DROPS_PER_REACT) continue;
                ++drops;
                SubscriptionChange memory dropped = _dropExpiredTriggerRef(key, i - 1);
                if (dropped.changed) closed = dropped;
            } else if (hit_.value >= ref.minAmount) {
                _forwardWatch(ref, hit_);
            }
        }
        _closeSubscription(closed);
    }

    function _forwardWatch(RuleRef storage ref_, WatchHit memory hit_) private {
        emit TriggerForwarded(ref_.chainId, ref_.executor, ref_.ruleId, hit_.triggerKey, hit_.value);
        SYSTEM.requestCallbackV_1_0(
            ISystemContract.CallbackConfiguration_V_1_0({
                chainId: ref_.chainId,
                recipient: ref_.executor,
                gasLimit: AlkawariLimits.CALLBACK_GAS_LIMIT,
                payload: abi.encodeCall(
                    IAlkawariCallback.onWatch,
                    (address(0), ref_.ruleId, hit_.triggerKey, hit_.counterparty, hit_.value, hit_.originTx)
                )
            })
        );
    }
}
