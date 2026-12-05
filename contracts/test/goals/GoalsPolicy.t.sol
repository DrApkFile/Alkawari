// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {GoalsFixture} from "./GoalsFixture.sol";
import {GoalState} from "../../src/goals/GoalState.sol";
import {ExecutorConfig} from "../../src/ExecutorConfig.sol";
import {GoalPlanInput, GoalReason} from "../../src/goals/GoalTypes.sol";

contract GoalsPolicyTest is GoalsFixture {
    function test_G05_changingTheBudgetDoesNotEraseAlreadyChargedSpend() public {
        uint256 id = _create(_input(), _oneGoal(50 * UNIT));
        _deliver(id, 8 * UNIT, keccak256("a"));
        vm.prank(owner);
        goals.setWalletPolicy(9 * UNIT, 0, false, 1);
        _deliver(id, 5 * UNIT, keccak256("b"));
        assertEq(goals.getPlan(id).totalPaid, 9 * UNIT);
        assertEq(goals.getWalletPolicy(owner).spentInDay, 9 * UNIT);
        assertEq(goals.getWalletPolicy(owner).version, 2);
    }

    function test_G05_cancellingAndCreatingAnotherPlanCannotResetTheWalletDay() public {
        uint256 id = _create(_input(), _oneGoal(50 * UNIT));
        _deliver(id, 8 * UNIT, keccak256("a"));
        vm.prank(owner);
        goals.cancelPlan(id);
        uint256 next = _create(_input(), _oneGoal(50 * UNIT));
        _deliver(next, 5 * UNIT, keccak256("b"));
        assertEq(goals.getPlan(next).totalPaid, 2 * UNIT);
        assertEq(goals.getWalletPolicy(owner).spentInDay, 10 * UNIT);
    }

    function test_G05_aLoweredBudgetBlocksUntilAnotherUtcDayAndBlockNumbersCannotResetIt() public {
        uint256 id = _create(_input(), _oneGoal(50 * UNIT));
        _deliver(id, 8 * UNIT, keccak256("a"));
        vm.prank(owner);
        goals.setWalletPolicy(3 * UNIT, 0, false, 1);
        vm.roll(block.number + 1_000_000);
        _refusal(id, keccak256("b"), GoalReason.WALLET_DAILY_CAP);
        _deliver(id, UNIT, keccak256("b"));
        vm.warp((vm.getBlockTimestamp() / 1 days + 1) * 1 days);
        _deliver(id, 5 * UNIT, keccak256("c"));
        assertEq(goals.getWalletPolicy(owner).spentInDay, 3 * UNIT);
        assertEq(goals.getPlan(id).totalPaid, 11 * UNIT);
    }

    function test_G05_staleVersionsAndSilentPolicyChangesOnCreateAreRefused() public {
        _create(_input(), _oneGoal(50 * UNIT));
        GoalPlanInput memory stale = _input();
        vm.prank(owner);
        goals.setWalletPolicy(9 * UNIT, UNIT, false, 1);
        vm.expectRevert(abi.encodeWithSelector(GoalState.GoalPolicyChanged.selector, uint64(1), uint64(2)));
        _create(stale, _oneGoal(50 * UNIT));
        GoalPlanInput memory changed = _input();
        changed.protectedBalance = 0;
        vm.expectRevert(GoalState.GoalPolicyMismatch.selector);
        _create(changed, _oneGoal(50 * UNIT));
    }

    function test_G08_aNewPlanCannotUnpauseAnExistingWalletPolicy() public {
        _create(_input(), _oneGoal(50 * UNIT));
        vm.prank(owner);
        goals.setWalletPolicy(10 * UNIT, 0, true, 1);
        uint256 id = _create(_input(), _oneGoal(50 * UNIT));
        assertTrue(goals.getWalletPolicy(owner).paused);
        _refusal(id, keccak256("paused"), GoalReason.WALLET_PAUSED);
        _deliver(id, 10 * UNIT, keccak256("paused"));
        assertEq(token.balanceOf(trip), 0);
    }

    function test_G08_aStrangerCanOnlyConfigureTheirOwnPolicy() public {
        _create(_input(), _oneGoal(50 * UNIT));
        address stranger = makeAddr("stranger");
        vm.prank(stranger);
        goals.setWalletPolicy(UNIT, 0, true, 0);
        assertFalse(goals.getWalletPolicy(owner).paused);
        assertEq(goals.getWalletPolicy(owner).perDay, 10 * UNIT);
        assertTrue(goals.getWalletPolicy(stranger).paused);
    }
}
