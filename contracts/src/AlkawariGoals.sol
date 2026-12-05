// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {IPayable} from "@reactive/src/interfaces/IPayable.sol";
import {TriggerTokenConfig} from "./AlkawariTypes.sol";
import {IERC20Minimal} from "./IAlkawari.sol";
import {GoalState} from "./goals/GoalState.sol";
import {GoalPlanning} from "./goals/GoalPlanning.sol";
import {GoalAllocation, GoalItem, GoalPlan, GoalPolicy, GoalReason} from "./goals/GoalTypes.sol";

contract AlkawariGoals is GoalPlanning {
    modifier callbackLock() {
        if (_executing) revert GoalReentered();
        _executing = true;
        _;
        _executing = false;
    }

    constructor(
        IPayable proxy_,
        address engine_,
        address token_,
        address[] memory tokens_,
        TriggerTokenConfig[] memory triggers_
    ) payable GoalState(proxy_, engine_, token_, tokens_, triggers_) {}

    /// @notice Settle callback debt using this contract's native-token balance.
    function coverDebt() external idle {
        _coverDebt();
    }

    /// @notice Authenticated Omni callback; refusals consume the trigger key and record a named outcome.
    function onTrigger(address reactive_, uint256 planId_, uint256 observedAmount_, bytes32 triggerKey_)
        external
        onlyServiceProvider
        onlyCallbackSender(reactive_)
        callbackLock
    {
        GoalPlan storage plan = _plans[planId_];
        if (plan.owner == address(0)) {
            _refuse(planId_, triggerKey_, GoalReason.PLAN_NOT_FOUND);
            return;
        }
        if (usedTriggerKey[planId_][triggerKey_]) {
            _refuse(planId_, triggerKey_, GoalReason.REPLAYED_TRIGGER);
            return;
        }
        usedTriggerKey[planId_][triggerKey_] = true;
        try this.previewPlan(planId_, observedAmount_) returns (GoalAllocation memory allocation) {
            if (allocation.total == 0) {
                _refuse(planId_, triggerKey_, allocation.reason);
                return;
            }
            try this.settleAllocation(planId_, triggerKey_, allocation) {
                if (allocation.reason != GoalReason.NONE) {
                    emit GoalAllocationStopped(planId_, triggerKey_, allocation.stoppedAt, allocation.reason);
                }
            } catch {
                _refuse(planId_, triggerKey_, GoalReason.TRANSFER_FAILED);
            }
        } catch {
            _refuse(planId_, triggerKey_, GoalReason.TOKEN_READ_FAILED);
        }
    }

    /// @notice Internal transaction boundary: selected transfers and counters either all settle or all roll back.
    function settleAllocation(uint256 planId_, bytes32 triggerKey_, GoalAllocation calldata allocation_) external {
        if (msg.sender != address(this) || !_executing) revert GoalOnlySelf();
        GoalPlan storage plan = _plans[planId_];
        GoalPolicy storage policy = _policies[plan.owner];
        uint64 today = _today();
        policy.spentInDay = _spent(policy.dayIndex, policy.spentInDay) + allocation_.total;
        policy.dayIndex = today;
        plan.spentInDay = _spent(plan.dayIndex, plan.spentInDay) + allocation_.total;
        plan.dayIndex = today;
        plan.totalPaid += allocation_.total;
        plan.runs += 1;
        GoalItem[] storage items = _items[planId_];
        for (uint256 i; i < items.length; ++i) {
            uint256 amount = allocation_.amounts[i];
            if (amount == 0) continue;
            GoalItem storage item = items[i];
            if (item.intervalSeconds != 0) {
                uint64 period = uint64((block.timestamp - plan.createdAt) / item.intervalSeconds);
                item.paidInPeriod = _paidThisPeriod(plan, item) + amount;
                item.periodIndex = period;
                if (item.paidInPeriod > item.target) revert GoalInvalid();
            }
            item.totalPaid += amount;
            if (item.intervalSeconds == 0 && item.totalPaid > item.target) revert GoalInvalid();
            emit GoalItemPaid(planId_, i, triggerKey_, amount, item.totalPaid, item.paidInPeriod);
        }
        for (uint256 i; i < items.length; ++i) {
            uint256 amount = allocation_.amounts[i];
            if (amount != 0 && !_pull(plan.owner, items[i].recipient, amount)) revert GoalTokenTransferFailed();
        }
        if (IERC20Minimal(actionToken).balanceOf(plan.owner) < policy.protectedBalance) revert GoalReserveBreached();
        emit RuleExecuted(planId_, triggerKey_, allocation_.total);
        if (_allGoalsComplete(items)) _close(planId_, true);
    }

    function _refuse(uint256 planId_, bytes32 key_, GoalReason reason_) private {
        emit GoalRunRefused(planId_, key_, reason_);
        emit RuleRefused(planId_, key_, uint8(reason_));
    }

    function _pull(address owner_, address recipient_, uint256 amount_) private returns (bool) {
        (bool ok, bytes memory returned) =
            actionToken.call(abi.encodeCall(IERC20Minimal.transferFrom, (owner_, recipient_, amount_)));
        if (!ok) return false;
        if (returned.length == 0) return actionToken.code.length != 0;
        return returned.length >= 32 && abi.decode(returned, (uint256)) == 1;
    }

    function _allGoalsComplete(GoalItem[] storage items_) private view returns (bool) {
        for (uint256 i; i < items_.length; ++i) {
            if (items_[i].intervalSeconds != 0 || items_[i].totalPaid < items_[i].target) return false;
        }
        return true;
    }
}
