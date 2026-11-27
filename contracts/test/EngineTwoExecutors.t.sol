// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { Vm } from "forge-std/Vm.sol";
import { AlkawariFixture } from "./AlkawariFixture.sol";
import { AlkawariExecutor } from "../src/AlkawariExecutor.sol";
import { ExecutorConfig } from "../src/ExecutorConfig.sol";

contract EngineTwoExecutorsTest is AlkawariFixture {
    event RuleExecuted(uint256 indexed ruleId, bytes32 indexed triggerKey, uint256 amount);

    uint256 internal constant RULES_PER_EXECUTOR = 8;
    uint256 internal constant SCHEDULE_RULES_PER_EXECUTOR = 8;
    uint64 internal constant EVERY = 600;
    bytes32 internal constant RULE_EXECUTED_TOPIC0 = keccak256("RuleExecuted(uint256,bytes32,uint256)");

    function test_registersAndCallsBackSixteenRulesFromTwoExecutorsAtEightEachOnOneSubscription() public {
        AlkawariExecutor second = _addSecondExecutor();
        for (uint256 i; i < RULES_PER_EXECUTOR; ++i) {
            _createAndRegister(_fixedRule(ONE_USDC));
            _createAndRegisterOn(second, _fixedRule(ONE_USDC));
        }
        bytes32 key = engine.subscriptionKeyFor(BASE_SEPOLIA, triggerTokenOnBase, uint256(uint160(owner)));
        assertEq(engine.subscriptionSize(key), 2 * RULES_PER_EXECUTOR);
        CallbackRequest[] memory requests =
            _reactCountingCallbacks(_transferLog(BASE_SEPOLIA, triggerTokenOnBase, owner, 50 * ONE_USDC, 1));
        assertEq(requests.length, 2 * RULES_PER_EXECUTOR);
        uint256[2] memory perExecutor;
        vm.recordLogs();
        for (uint256 i; i < requests.length; ++i) {
            perExecutor[requests[i].recipient == address(executor) ? 0 : 1] += 1;
            assertTrue(proxy.deliver(requests[i].recipient, requests[i].sender, requests[i].gasLimit, requests[i].payload));
        }
        assertEq(perExecutor[0], RULES_PER_EXECUTOR);
        assertEq(perExecutor[1], RULES_PER_EXECUTOR);
        assertEq(_countExecuted(), 2 * RULES_PER_EXECUTOR);
        assertEq(usdc.balanceOf(savings), 2 * RULES_PER_EXECUTOR * ONE_USDC);
    }

    function test_registersAndRunsSixteenScheduleRulesFromTwoExecutorsOnOneCronTickAndRefusesANinthPerExecutor()
        public
    {
        AlkawariExecutor second = _addSecondExecutor();
        for (uint256 i; i < SCHEDULE_RULES_PER_EXECUTOR; ++i) {
            address scheduleOwner = _scheduleOwner(i);
            _createAndRegisterAs(executor, scheduleOwner, _scheduleRule(EVERY, ONE_USDC));
            _createAndRegisterAs(second, scheduleOwner, _scheduleRule(EVERY, ONE_USDC));
        }
        assertEq(engine.scheduleCount(), 2 * SCHEDULE_RULES_PER_EXECUTOR);
        address freshOwner = _scheduleOwner(SCHEDULE_RULES_PER_EXECUTOR);
        vm.prank(freshOwner);
        vm.expectRevert(ExecutorConfig.CapacityReached.selector);
        second.createRule(_scheduleRule(EVERY, ONE_USDC));
        vm.warp(block.timestamp + EVERY);
        CallbackRequest[] memory requests = _reactCountingCallbacks(_cronLog());
        assertEq(requests.length, 2 * SCHEDULE_RULES_PER_EXECUTOR);
        uint256[2] memory perExecutor;
        vm.recordLogs();
        for (uint256 i; i < requests.length; ++i) {
            perExecutor[requests[i].recipient == address(executor) ? 0 : 1] += 1;
            assertTrue(proxy.deliver(requests[i].recipient, requests[i].sender, requests[i].gasLimit, requests[i].payload));
        }
        assertEq(perExecutor[0], SCHEDULE_RULES_PER_EXECUTOR);
        assertEq(perExecutor[1], SCHEDULE_RULES_PER_EXECUTOR);
        assertEq(_countExecuted(), 2 * SCHEDULE_RULES_PER_EXECUTOR);
        assertEq(usdc.balanceOf(savings), 2 * SCHEDULE_RULES_PER_EXECUTOR * ONE_USDC);
    }

    function _countExecuted() private returns (uint256 count_) {
        Vm.Log[] memory logs = vm.getRecordedLogs();
        for (uint256 i; i < logs.length; ++i) {
            if (logs[i].topics.length > 0 && logs[i].topics[0] == RULE_EXECUTED_TOPIC0) ++count_;
        }
    }
}
