// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {GoalsFixture} from "./GoalsFixture.sol";
import {GoalPlanInput, GoalPolicy} from "../../src/goals/GoalTypes.sol";

contract GoalsFuzzTest is GoalsFixture {
    function testFuzz_G03_twoPlansNeverExceedTheirSharedDailyBudget(uint96[] memory amounts_) public {
        uint256 first = _create(_input(), _oneGoal(100 * UNIT));
        uint256 second = _create(_input(), _oneGoal(100 * UNIT));
        uint256 count = amounts_.length > 24 ? 24 : amounts_.length;
        for (uint256 i; i < count; ++i) {
            _deliver(i % 2 == 0 ? first : second, bound(amounts_[i], 0, 20 * UNIT), keccak256(abi.encode(i)));
            uint256 total = goals.getPlan(first).totalPaid + goals.getPlan(second).totalPaid;
            assertLe(total, 10 * UNIT);
            assertEq(total, goals.getWalletPolicy(owner).spentInDay);
            assertEq(total, token.balanceOf(trip));
        }
    }

    function testFuzz_G02_finalPaymentsNeverOvershootTheLifetimeTarget(uint96 target_, uint96[] memory amounts_)
        public
    {
        uint256 target = bound(target_, 1, 30 * UNIT);
        uint256 id = _create(_input(), _oneGoal(target));
        uint256 count = amounts_.length > 12 ? 12 : amounts_.length;
        for (uint256 i; i < count; ++i) {
            if (i % 3 == 0) vm.warp((vm.getBlockTimestamp() / 1 days + 1) * 1 days);
            bytes32 key = keccak256(abi.encode(i));
            _deliver(id, bound(amounts_[i], 0, 20 * UNIT), key);
            uint256 paid = goals.getPlan(id).totalPaid;
            _deliver(id, 20 * UNIT, key);
            assertEq(goals.getPlan(id).totalPaid, paid);
            assertLe(paid, target);
            assertEq(goals.getPlan(id).completed, paid == target);
            assertEq(token.balanceOf(trip), paid);
        }
    }

    function testFuzz_G04_externalSpendingCannotMakeGoalsPaymentsCrossTheBalanceFloor(uint96 reserve_, uint96 external_)
        public
    {
        uint256 reserve = bound(reserve_, 0, 100 * UNIT);
        GoalPlanInput memory input = _input();
        input.protectedBalance = reserve;
        uint256 id = _create(input, _oneGoal(100 * UNIT));
        uint256 externalSpend = bound(external_, 0, 100 * UNIT);
        vm.prank(owner);
        token.transfer(savings, externalSpend);
        uint256 before = token.balanceOf(owner);
        _deliver(id, 10 * UNIT, keccak256("reserve-fuzz"));
        uint256 paid = goals.getPlan(id).totalPaid;
        assertLe(paid, before > reserve ? before - reserve : 0);
        assertEq(token.balanceOf(owner), before - paid);
        GoalPolicy memory policy = goals.getWalletPolicy(owner);
        assertEq(policy.spentInDay, paid);
    }
}
