// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {GoalsFixture} from "./GoalsFixture.sol";
import {GoalState} from "../../src/goals/GoalState.sol";
import {GoalItemInput, GoalPlanInput, GoalReason} from "../../src/goals/GoalTypes.sol";
import {AbstractPayer} from "@reactive/src/base/AbstractPayer.sol";
import {AbstractCallback} from "@reactive/src/base/AbstractCallback.sol";

contract GoalsSafetyTest is GoalsFixture {
    function test_G07_aLaterFailedTransferRollsBackEveryEarlierTransferAndCounter() public {
        uint256 id = _create(_input(), _entries());
        token.setFailRecipient(trip);
        _refusal(id, keccak256("failed"), GoalReason.TRANSFER_FAILED);
        _deliver(id, 8 * UNIT, keccak256("failed"));
        assertEq(token.balanceOf(landlord), 0);
        assertEq(token.balanceOf(trip), 0);
        assertEq(token.balanceOf(owner), 100 * UNIT);
        assertEq(goals.getPlan(id).totalPaid, 0);
        assertEq(goals.getPlan(id).runs, 0);
        assertEq(goals.getWalletPolicy(owner).spentInDay, 0);
        assertEq(goals.getItems(id)[0].paidInPeriod, 0);
        assertTrue(goals.usedTriggerKey(id, keccak256("failed")));
        token.setFailRecipient(address(0));
        _refusal(id, keccak256("failed"), GoalReason.REPLAYED_TRIGGER);
        _deliver(id, 8 * UNIT, keccak256("failed"));
        assertEq(token.balanceOf(landlord), 0);
        _deliver(id, 8 * UNIT, keccak256("next"));
        assertEq(token.balanceOf(landlord), 3 * UNIT);
        assertEq(token.balanceOf(trip), 5 * UNIT);
    }

    function test_G08_authenticatesTheProxyAndTheEngineIndependently() public {
        uint256 id = _create(_input(), _entries());
        vm.expectRevert(abi.encodeWithSelector(AbstractPayer.NotAuthorized.selector, address(this), address(proxy)));
        goals.onTrigger(address(engine), id, UNIT, keccak256("direct"));
        vm.prank(address(proxy));
        vm.expectRevert(
            abi.encodeWithSelector(AbstractCallback.CallbackNotAuthorized.selector, address(this), address(engine))
        );
        goals.onTrigger(address(this), id, UNIT, keccak256("foreign"));
        assertEq(goals.getPlan(id).runs, 0);
    }

    function test_G08_replayingASuccessfulCallbackCannotPayAgain() public {
        uint256 id = _create(_input(), _oneGoal(50 * UNIT));
        _deliver(id, UNIT, keccak256("one"));
        _refusal(id, keccak256("one"), GoalReason.REPLAYED_TRIGGER);
        _deliver(id, UNIT, keccak256("one"));
        assertEq(token.balanceOf(trip), UNIT);
        assertEq(goals.getPlan(id).runs, 1);
    }

    function test_G08_onlyTheOwnerCanPauseAndResumeWithoutResettingProgress() public {
        uint256 id = _create(_input(), _oneGoal(50 * UNIT));
        vm.expectRevert(GoalState.GoalNotOwner.selector);
        goals.setPlanPaused(id, true);
        _deliver(id, UNIT, keccak256("a"));
        vm.prank(owner);
        goals.setPlanPaused(id, true);
        _refusal(id, keccak256("b"), GoalReason.PAUSED);
        _deliver(id, UNIT, keccak256("b"));
        vm.prank(owner);
        goals.setPlanPaused(id, false);
        _deliver(id, UNIT, keccak256("c"));
        assertEq(goals.getPlan(id).totalPaid, 2 * UNIT);
    }

    function test_G08_reentrantCallbacksCannotAddAnAllocation() public {
        uint256 id = _create(_input(), _oneGoal(50 * UNIT));
        bytes memory payload = abi.encodeCall(goals.onTrigger, (address(0), id, 10 * UNIT, keccak256("inner")));
        token.reenter(
            address(proxy), abi.encodeCall(proxy.deliver, (address(goals), address(engine), uint64(1_000_000), payload))
        );
        _deliver(id, UNIT, keccak256("outer"));
        assertEq(goals.getPlan(id).totalPaid, UNIT);
        assertFalse(goals.usedTriggerKey(id, keccak256("inner")));
        assertEq(goals.getWalletPolicy(owner).spentInDay, UNIT);
    }

    function test_G08_tokenReadFailureIsARecordedRefusalWithoutFakeZeroBalances() public {
        uint256 id = _create(_input(), _oneGoal(50 * UNIT));
        token.setFailReads(true);
        _refusal(id, keccak256("read"), GoalReason.TOKEN_READ_FAILED);
        _deliver(id, UNIT, keccak256("read"));
        assertEq(goals.getPlan(id).runs, 0);
        assertTrue(goals.usedTriggerKey(id, keccak256("read")));
    }

    function test_G08_anExpiredPlanCanBeFreedByAnyoneButNeverPays() public {
        GoalPlanInput memory input = _input();
        uint256 id = _create(input, _oneGoal(50 * UNIT));
        vm.warp(input.expiresAt);
        _refusal(id, keccak256("late"), GoalReason.EXPIRED);
        _deliver(id, UNIT, keccak256("late"));
        goals.cancelPlan(id);
        assertTrue(goals.getPlan(id).cancelled);
        assertEq(goals.activePlansByOwner(owner), 0);
    }
}
