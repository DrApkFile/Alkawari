// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {Vm} from "forge-std/Test.sol";
import {GoalsFixture} from "./GoalsFixture.sol";
import {GoalItemInput, GoalPlanInput} from "../../src/goals/GoalTypes.sol";
import {TriggerKind} from "../../src/AlkawariTypes.sol";

contract GoalsEngineTest is GoalsFixture {
    function test_G09_theExistingOmniEngineRegistersDispatchesAndClosesACompletedGoalPlan() public {
        vm.recordLogs();
        uint256 id = _create(_input(), _oneGoal(5 * UNIT));
        _relay(vm.getRecordedLogs());
        bytes32 key = engine.subscriptionKeyFor(BASE, originToken, uint256(uint160(owner)));
        assertEq(engine.subscriptionSize(key), 1);
        vm.recordLogs();
        vm.prank(SYSTEM);
        engine.react(_transferLog(BASE, originToken, owner, 10 * UNIT, 1));
        CallbackRequest[] memory requests = _callbackRequests(vm.getRecordedLogs());
        assertEq(requests.length, 1);
        assertEq(requests[0].recipient, address(goals));
        vm.recordLogs();
        assertTrue(proxy.deliver(requests[0].recipient, requests[0].sender, requests[0].gasLimit, requests[0].payload));
        Vm.Log[] memory settled = vm.getRecordedLogs();
        assertEq(token.balanceOf(trip), 5 * UNIT);
        assertTrue(goals.getPlan(id).completed);
        _relay(settled);
        assertEq(engine.subscriptionSize(key), 0);
    }

    function test_G09_cronDrivesTheSameBillPriorityAndSharedBudgetChecks() public {
        GoalPlanInput memory input = _input();
        input.triggerKind = TriggerKind.SCHEDULE;
        input.triggerChainId = 0;
        input.triggerToken = address(0);
        input.everySeconds = 120;
        input.expiresAt = uint64(vm.getBlockTimestamp() + 5 days);
        vm.recordLogs();
        uint256 id = _create(input, _entries());
        _relay(vm.getRecordedLogs());
        assertEq(engine.scheduleCount(), 1);
        vm.warp(uint256(goals.getPlan(id).createdAt) + 120);
        vm.recordLogs();
        vm.prank(SYSTEM);
        engine.react(_cronLog());
        CallbackRequest[] memory requests = _callbackRequests(vm.getRecordedLogs());
        assertEq(requests.length, 1);
        assertTrue(proxy.deliver(requests[0].recipient, requests[0].sender, requests[0].gasLimit, requests[0].payload));
        assertEq(token.balanceOf(landlord), 3 * UNIT);
        assertEq(token.balanceOf(trip), 5 * UNIT);
        assertEq(token.balanceOf(savings), 2 * UNIT);
        assertEq(goals.getWalletPolicy(owner).spentInDay, 10 * UNIT);
    }

    function test_G13_fourFirstPaymentsFitInsideTheReducedCallbackStipend() public {
        GoalItemInput[] memory entries = new GoalItemInput[](4);
        entries[0] = GoalItemInput("first", landlord, UNIT, 0);
        entries[1] = GoalItemInput("second", trip, UNIT, 0);
        entries[2] = GoalItemInput("third", savings, UNIT, 0);
        address fourth = makeAddr("fourth");
        entries[3] = GoalItemInput("fourth", fourth, UNIT, 0);
        uint256 id = _create(_input(), entries);
        bytes memory payload = abi.encodeCall(goals.onTrigger, (address(0), id, 4 * UNIT, keccak256("four")));
        assertTrue(proxy.deliver(address(goals), address(engine), 750_000, payload));
        assertEq(token.balanceOf(landlord), UNIT);
        assertEq(token.balanceOf(trip), UNIT);
        assertEq(token.balanceOf(savings), UNIT);
        assertEq(token.balanceOf(fourth), UNIT);
        assertTrue(goals.getPlan(id).completed);
    }
}
