// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {GoalsFixture} from "./GoalsFixture.sol";
import {GoalAllocation, GoalItem, GoalPlanInput, GoalReason} from "../../src/goals/GoalTypes.sol";

contract GoalsAllocationTest is GoalsFixture {
    function test_G01_fundsTheWholeDueBillBeforeSavingsAndStopsExactlyAtTheFirstSavingsTarget() public {
        uint256 id = _create(_input(), _entries());
        _deliver(id, 6 * UNIT, keccak256("first"));
        assertEq(token.balanceOf(landlord), 3 * UNIT);
        assertEq(token.balanceOf(trip), 3 * UNIT);
        assertEq(token.balanceOf(savings), 0);
        _deliver(id, 4 * UNIT, keccak256("second"));
        assertEq(token.balanceOf(trip), 5 * UNIT);
        assertEq(token.balanceOf(savings), 2 * UNIT);
        GoalItem[] memory items = goals.getItems(id);
        assertEq(items[1].totalPaid, items[1].target);
        assertEq(goals.getWalletPolicy(owner).spentInDay, 10 * UNIT);
    }

    function test_G01_neverPartiallyPaysABillOrLetsSavingsJumpAheadOfIt() public {
        uint256 id = _create(_input(), _entries());
        _refusal(id, keccak256("small"), GoalReason.BILL_NEEDS_FULL_AMOUNT);
        _deliver(id, 2 * UNIT, keccak256("small"));
        assertEq(goals.getPlan(id).totalPaid, 0);
        assertEq(token.balanceOf(landlord), 0);
        assertEq(token.balanceOf(trip), 0);
        assertEq(token.balanceOf(savings), 0);
    }

    function test_G02_clampsAFinalPartialPaymentAndClosesACompletedGoalPlan() public {
        uint256 id = _create(_input(), _oneGoal(5 * UNIT));
        _deliver(id, 3 * UNIT, keccak256("a"));
        _deliver(id, 9 * UNIT, keccak256("b"));
        assertEq(token.balanceOf(trip), 5 * UNIT);
        assertTrue(goals.getPlan(id).completed);
        assertEq(goals.activePlansByOwner(owner), 0);
        _refusal(id, keccak256("c"), GoalReason.GOALS_COMPLETE);
        _deliver(id, 9 * UNIT, keccak256("c"));
        assertEq(token.balanceOf(trip), 5 * UNIT);
    }

    function test_G03_separatePlansCompeteForOneSharedDailyBudget() public {
        uint256 a = _create(_input(), _oneGoal(20 * UNIT));
        uint256 b = _create(_input(), _oneGoal(20 * UNIT));
        _deliver(a, 7 * UNIT, keccak256("a"));
        _deliver(b, 7 * UNIT, keccak256("b"));
        assertEq(goals.getPlan(a).totalPaid, 7 * UNIT);
        assertEq(goals.getPlan(b).totalPaid, 3 * UNIT);
        assertEq(goals.getWalletPolicy(owner).spentInDay, 10 * UNIT);
        _refusal(b, keccak256("c"), GoalReason.WALLET_DAILY_CAP);
        _deliver(b, UNIT, keccak256("c"));
        assertEq(token.balanceOf(trip), 10 * UNIT);
    }

    function test_G04_limitsEveryDebitToTheBalanceAboveTheProtectedFloor() public {
        GoalPlanInput memory input = _input();
        input.protectedBalance = 95 * UNIT;
        uint256 id = _create(input, _oneGoal(20 * UNIT));
        _deliver(id, 10 * UNIT, keccak256("a"));
        assertEq(token.balanceOf(owner), 95 * UNIT);
        assertEq(token.balanceOf(trip), 5 * UNIT);
        _refusal(id, keccak256("b"), GoalReason.PROTECTED_BALANCE);
        _deliver(id, 10 * UNIT, keccak256("b"));
        assertEq(token.balanceOf(owner), 95 * UNIT);
    }

    function test_G04_readsTheRealBalanceAfterAnOwnerSpendsOutsideTheExecutor() public {
        GoalPlanInput memory input = _input();
        input.protectedBalance = 10 * UNIT;
        uint256 id = _create(input, _oneGoal(20 * UNIT));
        vm.prank(owner);
        token.transfer(landlord, 89 * UNIT);
        _deliver(id, 10 * UNIT, keccak256("a"));
        assertEq(token.balanceOf(owner), 10 * UNIT);
        assertEq(token.balanceOf(trip), UNIT);
    }

    function test_G06_restartsOnlyTheCurrentBillPeriodWithoutCatchingUpMissedPeriods() public {
        uint256 id = _create(_input(), _entries());
        uint256 created = goals.getPlan(id).createdAt;
        _deliver(id, 3 * UNIT, keccak256("a"));
        vm.warp(created + 3 days - 1);
        _deliver(id, 3 * UNIT, keccak256("b"));
        vm.warp(created + 3 days);
        _deliver(id, 3 * UNIT, keccak256("c"));
        assertEq(token.balanceOf(landlord), 9 * UNIT);
        assertEq(goals.getItems(id)[0].paidInPeriod, 3 * UNIT);
        assertEq(goals.getItems(id)[0].periodIndex, 3);
    }

    function test_G01_previewExplainsABlockedBillWithoutTransferringTokens() public {
        uint256 id = _create(_input(), _entries());
        GoalAllocation memory quote = goals.previewPlan(id, 2 * UNIT);
        assertEq(quote.total, 0);
        assertEq(uint8(quote.reason), uint8(GoalReason.BILL_NEEDS_FULL_AMOUNT));
        assertEq(token.balanceOf(owner), 100 * UNIT);
        assertEq(goals.getPlan(id).runs, 0);
    }
}
