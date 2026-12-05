// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {Vm} from "forge-std/Test.sol";
import {GoalsFixture} from "./GoalsFixture.sol";
import {GoalReason} from "../../src/goals/GoalTypes.sol";

contract GoalsRefusalEventsTest is GoalsFixture {
    function test_G08_expectedRefusalsEmitTheStandardAndDetailedEventsWithOneGoalScopedReason() public {
        uint256 id = _create(_input(), _entries());
        bytes32 key = keccak256("bill-does-not-fit");
        vm.recordLogs();
        _deliver(id, UNIT, key);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        uint256 standard;
        uint256 detailed;
        for (uint256 i; i < logs.length; ++i) {
            if (logs[i].emitter != address(goals)) continue;
            if (logs[i].topics[0] == keccak256("RuleRefused(uint256,bytes32,uint8)")) standard += 1;
            else if (logs[i].topics[0] == keccak256("GoalRunRefused(uint256,bytes32,uint8)")) detailed += 1;
            else continue;
            assertEq(uint256(logs[i].topics[1]), id);
            assertEq(logs[i].topics[2], key);
            assertEq(abi.decode(logs[i].data, (uint8)), uint8(GoalReason.BILL_NEEDS_FULL_AMOUNT));
        }
        assertEq(standard, 1);
        assertEq(detailed, 1);
        assertEq(goals.getPlan(id).totalPaid, 0);
        assertEq(token.balanceOf(owner), 100 * UNIT);
        assertTrue(goals.usedTriggerKey(id, key));
    }
}
