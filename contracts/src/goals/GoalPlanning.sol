// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {IERC20Minimal} from "../IAlkawari.sol";
import {TriggerKind} from "../AlkawariTypes.sol";
import {GoalBook} from "./GoalBook.sol";
import {GoalAllocation, GoalItem, GoalPlan, GoalPolicy, GoalReason} from "./GoalTypes.sol";

abstract contract GoalPlanning is GoalBook {
    /// @notice Preview one eligible trigger against current balances, policy and settled progress; no tokens move.
    function previewPlan(uint256 planId_, uint256 observedAmount_)
        external
        view
        returns (GoalAllocation memory allocation_)
    {
        GoalPlan storage plan = _plans[planId_];
        allocation_.reason = _stateReason(plan);
        if (allocation_.reason != GoalReason.NONE) return allocation_;
        (uint256 available, GoalReason reason) = _available(plan, observedAmount_);
        if (reason != GoalReason.NONE) {
            allocation_.reason = reason;
            return allocation_;
        }
        GoalItem[] storage items = _items[planId_];
        for (uint256 i; i < items.length; ++i) {
            GoalItem storage item = items[i];
            uint256 paid = item.intervalSeconds == 0 ? item.totalPaid : _paidThisPeriod(plan, item);
            if (paid >= item.target) continue;
            uint256 remaining = item.target - paid;
            if (available == 0) {
                allocation_.reason = GoalReason.TRIGGER_BUDGET_EXHAUSTED;
                allocation_.stoppedAt = uint8(i);
                break;
            }
            if (item.intervalSeconds != 0 && remaining > available) {
                allocation_.reason = GoalReason.BILL_NEEDS_FULL_AMOUNT;
                allocation_.stoppedAt = uint8(i);
                break;
            }
            uint256 amount = remaining < available ? remaining : available;
            allocation_.amounts[i] = amount;
            allocation_.total += amount;
            available -= amount;
        }
        if (allocation_.total == 0 && allocation_.reason == GoalReason.NONE) {
            allocation_.reason = GoalReason.NOTHING_DUE;
        }
    }

    function _stateReason(GoalPlan storage plan_) internal view returns (GoalReason) {
        if (plan_.owner == address(0)) return GoalReason.PLAN_NOT_FOUND;
        if (plan_.completed) return GoalReason.GOALS_COMPLETE;
        if (plan_.cancelled) return GoalReason.CANCELLED;
        if (plan_.paused) return GoalReason.PAUSED;
        if (block.timestamp >= plan_.terms.expiresAt) return GoalReason.EXPIRED;
        return GoalReason.NONE;
    }

    function _available(GoalPlan storage plan_, uint256 observed_) private view returns (uint256, GoalReason) {
        GoalPolicy storage policy = _policies[plan_.owner];
        if (policy.paused) return (0, GoalReason.WALLET_PAUSED);
        uint256 walletSpent = _spent(policy.dayIndex, policy.spentInDay);
        if (walletSpent >= policy.perDay) return (0, GoalReason.WALLET_DAILY_CAP);
        uint256 planSpent = _spent(plan_.dayIndex, plan_.spentInDay);
        if (planSpent >= plan_.terms.perDay) return (0, GoalReason.PLAN_DAILY_CAP);
        IERC20Minimal token = IERC20Minimal(actionToken);
        uint256 balance = token.balanceOf(plan_.owner);
        if (balance <= policy.protectedBalance) return (0, GoalReason.PROTECTED_BALANCE);
        uint256 allowance = token.allowance(plan_.owner, address(this));
        if (allowance == 0) return (0, GoalReason.INSUFFICIENT_ALLOWANCE);
        uint256 amount = plan_.terms.perRun;
        amount = _min(amount, policy.perDay - walletSpent);
        amount = _min(amount, plan_.terms.perDay - planSpent);
        amount = _min(amount, balance - policy.protectedBalance);
        amount = _min(amount, allowance);
        if (plan_.terms.triggerKind == TriggerKind.TOKEN_RECEIVED) amount = _min(amount, observed_);
        return amount == 0 ? (0, GoalReason.AMOUNT_ZERO) : (amount, GoalReason.NONE);
    }

    function _paidThisPeriod(GoalPlan storage plan_, GoalItem storage item_) internal view returns (uint256) {
        uint64 period = uint64((block.timestamp - plan_.createdAt) / item_.intervalSeconds);
        return period == item_.periodIndex ? item_.paidInPeriod : 0;
    }

    function _min(uint256 a_, uint256 b_) private pure returns (uint256) {
        return a_ < b_ ? a_ : b_;
    }
}
