// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { AlkawariFixture } from "./AlkawariFixture.sol";
import { IExecutorState, ProbeReading } from "./mocks/MockUSDC.sol";
import { IAlkawariExecutorEvents } from "../src/IAlkawari.sol";
import { RefusalReason, RuleView } from "../src/AlkawariTypes.sol";

contract ExecutorOrderingTest is AlkawariFixture, IAlkawariExecutorEvents {
    bytes32 internal constant FIRST = keccak256("first");
    bytes32 internal constant FAILING = keccak256("failing");
    bytes32 internal constant LATER = keccak256("later");

    function test_writesTriggerKeyRunsAndSpendBeforeTheTokenCall() public {
        uint256 ruleId = _create(_fixedRule(2 * ONE_USDC));
        usdc.probeDuringTransferFrom(IExecutorState(address(executor)), ruleId, FIRST);
        _deliver(ruleId, 0, FIRST);
        ProbeReading memory reading = usdc.reading();
        assertTrue(reading.taken, "token was not called");
        assertTrue(reading.triggerKeyUsed, "trigger key written after the token call");
        assertEq(reading.runs, 1, "runs written after the token call");
        assertEq(reading.spentInDay, 2 * ONE_USDC, "spend written after the token call");
    }

    function test_rollsBackRunsAndSpendOnTransferFailedButKeepsTheTriggerKeyUsed() public {
        uint256 ruleId = _create(_fixedRule(2 * ONE_USDC));
        _deliver(ruleId, 0, FIRST);
        RuleView memory beforeFailure = executor.getRule(ruleId);
        usdc.setFailTransfers(true);
        usdc.probeDuringTransferFrom(IExecutorState(address(executor)), ruleId, FAILING);
        _expectRefusal(ruleId, FAILING, RefusalReason.TRANSFER_FAILED);
        _deliver(ruleId, 0, FAILING);
        ProbeReading memory during = usdc.reading();
        assertEq(during.runs, 2, "run not written before the failing call");
        assertEq(during.spentInDay, 4 * ONE_USDC, "spend not written before the failing call");
        RuleView memory afterFailure = executor.getRule(ruleId);
        assertEq(afterFailure.runs, beforeFailure.runs);
        assertEq(afterFailure.dayIndex, beforeFailure.dayIndex);
        assertEq(afterFailure.spentInDay, beforeFailure.spentInDay);
        assertTrue(executor.usedTriggerKey(ruleId, FAILING));
        usdc.setFailTransfers(false);
        _expectRefusal(ruleId, FAILING, RefusalReason.REPLAYED_TRIGGER);
        _deliver(ruleId, 0, FAILING);
        vm.expectEmit(address(executor));
        emit RuleExecuted(ruleId, LATER, 2 * ONE_USDC);
        _deliver(ruleId, 0, LATER);
        assertEq(usdc.balanceOf(savings), 4 * ONE_USDC);
    }

    function test_rollsBackToThePreviousDayBucketWhenTheFirstRunOfANewDayFails() public {
        uint256 ruleId = _create(_fixedRule(2 * ONE_USDC));
        _deliver(ruleId, 0, FIRST);
        vm.warp(block.timestamp + 1 days);
        usdc.setFailTransfers(true);
        _deliver(ruleId, 0, FAILING);
        RuleView memory rule = executor.getRule(ruleId);
        assertEq(rule.dayIndex, START_TIME / 1 days);
        assertEq(rule.spentInDay, 2 * ONE_USDC);
        assertEq(rule.runs, 1);
    }

    function _expectRefusal(uint256 ruleId_, bytes32 key_, uint8 reason_) internal {
        vm.expectEmit(address(executor));
        emit RuleRefused(ruleId_, key_, reason_);
    }
}
