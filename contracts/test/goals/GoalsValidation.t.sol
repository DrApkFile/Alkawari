// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {GoalsFixture} from "./GoalsFixture.sol";
import {ExecutorConfig} from "../../src/ExecutorConfig.sol";
import {GoalState} from "../../src/goals/GoalState.sol";
import {GoalItemInput, GoalPlanInput} from "../../src/goals/GoalTypes.sol";
import {TriggerKind} from "../../src/AlkawariTypes.sol";

contract GoalsValidationTest is GoalsFixture {
    function test_G08_scheduleCapacityIsSharedAcrossOwnersAndExpiredCleanupFreesIt() public {
        uint256 maximum = goals.maxScheduleRules();
        for (uint256 i; i < maximum; ++i) {
            owner = makeAddr(vm.toString(i));
            _create(_scheduleInput(), _oneGoal(UNIT));
        }
        owner = makeAddr("next schedule owner");
        GoalPlanInput memory input = _scheduleInput();
        vm.expectRevert(ExecutorConfig.CapacityReached.selector);
        _create(input, _oneGoal(UNIT));
        assertEq(goals.ruleCount(), maximum);
        vm.warp(vm.getBlockTimestamp() + 5 days);
        goals.cancelPlan(1);
        assertEq(_create(_scheduleInput(), _oneGoal(UNIT)), maximum + 1);
    }

    function _scheduleInput() private view returns (GoalPlanInput memory input_) {
        input_ = _input();
        input_.triggerKind = TriggerKind.SCHEDULE;
        input_.triggerChainId = 0;
        input_.triggerToken = address(0);
        input_.everySeconds = 120;
        input_.expiresAt = uint64(vm.getBlockTimestamp() + 5 days);
    }

    function test_G01_aSavingsEntryCannotPrecedeAPriorityBill() public {
        GoalPlanInput memory input = _input();
        GoalItemInput[] memory entries = _entries();
        entries[0].intervalSeconds = 0;
        entries[1].intervalSeconds = 1 days;
        vm.expectRevert(GoalState.GoalPriorityInvalid.selector);
        _create(input, entries);
    }

    function test_G01_aBillMustFitBothThePerTriggerAndSharedDailyLimits() public {
        GoalPlanInput memory original = _input();
        GoalItemInput[] memory entries = _entries();
        entries[0].target = 11 * UNIT;
        vm.expectRevert(ExecutorConfig.LimitAboveMax.selector);
        _create(original, entries);
        GoalPlanInput memory input = _input();
        input.walletPerDay = 2 * UNIT;
        vm.expectRevert(ExecutorConfig.LimitAboveMax.selector);
        _create(input, _entries());
    }

    function test_G10_unknownTriggerAssetsAndNonDayBillIntervalsAreRefused() public {
        GoalPlanInput memory input = _input();
        input.triggerToken = makeAddr("unknown-token");
        vm.expectRevert(ExecutorConfig.TokenNotAllowed.selector);
        _create(input, _entries());
        GoalItemInput[] memory entries = _entries();
        entries[0].intervalSeconds = 1 days + 1;
        input = _input();
        vm.expectRevert(GoalState.GoalInvalid.selector);
        _create(input, entries);
    }

    function test_G10_aTargetCannotPretendToSaveByPayingTheSameWallet() public {
        GoalPlanInput memory input = _input();
        GoalItemInput[] memory entries = _oneGoal(UNIT);
        entries[0].recipient = owner;
        vm.expectRevert(ExecutorConfig.RecipientInvalid.selector);
        _create(input, entries);
    }

    function test_G10_zeroTargetsAndDuplicateLabelsAreRefused() public {
        GoalPlanInput memory input = _input();
        vm.expectRevert(ExecutorConfig.AmountInvalid.selector);
        _create(input, _oneGoal(0));
        GoalItemInput[] memory entries = _entries();
        entries[1].label = entries[0].label;
        vm.expectRevert(GoalState.GoalLabelInvalid.selector);
        _create(input, entries);
    }

    function test_G08_cancelledPlansCannotBeResumedOrFreeCapacityTwice() public {
        uint256 id = _create(_input(), _oneGoal(UNIT));
        vm.prank(owner);
        goals.cancelPlan(id);
        vm.prank(owner);
        vm.expectRevert(GoalState.GoalAlreadyStopped.selector);
        goals.setPlanPaused(id, false);
        vm.prank(owner);
        vm.expectRevert(GoalState.GoalAlreadyStopped.selector);
        goals.cancelPlan(id);
        assertEq(goals.activePlansByOwner(owner), 0);
    }

    function test_G08_activePlanCapacityIsEnforcedBeforeAnyNewSubscription() public {
        for (uint256 i; i < 4; ++i) _create(_input(), _oneGoal(UNIT));
        GoalPlanInput memory input = _input();
        vm.expectRevert(ExecutorConfig.CapacityReached.selector);
        _create(input, _oneGoal(UNIT));
        assertEq(goals.ruleCount(), 4);
    }
}
