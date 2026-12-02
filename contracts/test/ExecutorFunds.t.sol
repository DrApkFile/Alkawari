// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { Vm } from "forge-std/Vm.sol";
import { AlkawariFixture } from "./AlkawariFixture.sol";
import { IAlkawariExecutorEvents } from "../src/IAlkawari.sol";
import { RefusalReason, RuleInput } from "../src/AlkawariTypes.sol";

contract ExecutorFundsTest is AlkawariFixture, IAlkawariExecutorEvents {
    bytes32 internal constant TRANSFER_EVENT = keccak256("Transfer(address,address,uint256)");

    function test_A06_refusesAndRecordsDailyCapAcrossTwoRunsInTheSameUtcDayAndAllowsTheNextUtcDay() public {
        RuleInput memory input = _fixedRule(60 * ONE_USDC);
        input.perDay = 100 * ONE_USDC;
        uint256 ruleId = _create(input);
        uint256 dayStart = (block.timestamp / 1 days) * 1 days;
        vm.warp(dayStart + 1 hours);
        _deliver(ruleId, 0, keccak256("run-1"));
        vm.warp(dayStart + 1 days - 1);
        vm.roll(block.number + 1_000_000);
        _expectRefusal(ruleId, keccak256("run-2"), RefusalReason.DAILY_CAP);
        _deliver(ruleId, 0, keccak256("run-2"));
        assertEq(usdc.balanceOf(savings), 60 * ONE_USDC);
        vm.warp(dayStart + 1 days);
        vm.expectEmit(address(executor));
        emit RuleExecuted(ruleId, keccak256("run-3"), 60 * ONE_USDC);
        _deliver(ruleId, 0, keccak256("run-3"));
        assertEq(usdc.balanceOf(savings), 120 * ONE_USDC);
    }

    function test_refusesWithInsufficientAllowanceAndInsufficientBalanceWithoutMovingFunds() public {
        uint256 ruleId = _create(_fixedRule(ONE_USDC));
        vm.prank(owner);
        usdc.approve(address(executor), ONE_USDC - 1);
        _expectRefusal(ruleId, keccak256("a"), RefusalReason.INSUFFICIENT_ALLOWANCE);
        _deliver(ruleId, 0, keccak256("a"));
        vm.startPrank(owner);
        usdc.approve(address(executor), type(uint256).max);
        usdc.transfer(makeAddr("elsewhere"), OWNER_FUNDS);
        vm.stopPrank();
        _expectRefusal(ruleId, keccak256("b"), RefusalReason.INSUFFICIENT_BALANCE);
        _deliver(ruleId, 0, keccak256("b"));
        assertEq(usdc.balanceOf(savings), 0);
    }

    function test_refusesWithTransferFailedWhenTheTokenReturnsFalseAndCountsNoRun() public {
        uint256 ruleId = _create(_fixedRule(ONE_USDC));
        usdc.setFailTransfers(true);
        _expectRefusal(ruleId, keccak256("a"), RefusalReason.TRANSFER_FAILED);
        _deliver(ruleId, 0, keccak256("a"));
        assertEq(executor.getRule(ruleId).runs, 0);
        assertEq(executor.getRule(ruleId).spentInDay, 0);
    }

    function test_refusesWithTransferFailedWhenTransferFromRevertsWithEmptyDataAndCountsNoRun() public {
        uint256 ruleId = _create(_fixedRule(ONE_USDC));
        usdc.setRevertTransfersSilently(true);
        _expectRefusal(ruleId, keccak256("a"), RefusalReason.TRANSFER_FAILED);
        _deliver(ruleId, 0, keccak256("a"));
        assertEq(executor.getRule(ruleId).runs, 0);
        assertEq(executor.getRule(ruleId).spentInDay, 0);
        assertEq(usdc.balanceOf(savings), 0);
    }

    function test_refusesWithAmountZeroWhenThePercentRoundsToNothing() public {
        uint256 ruleId = _create(_percentRule(1));
        _expectRefusal(ruleId, keccak256("a"), RefusalReason.AMOUNT_ZERO);
        _deliver(ruleId, 9_999, keccak256("a"));
    }

    function test_notifyRuleEmitsAlertAndMovesNoFunds() public {
        uint256 ruleId = _create(_notifyRule());
        vm.recordLogs();
        vm.expectEmit(address(executor));
        emit Alert(ruleId, keccak256("a"), 7 * ONE_USDC);
        _deliver(ruleId, 7 * ONE_USDC, keccak256("a"));
        Vm.Log[] memory logs = vm.getRecordedLogs();
        for (uint256 i; i < logs.length; ++i) {
            assertTrue(logs[i].topics[0] != TRANSFER_EVENT, "notify moved funds");
        }
        assertEq(usdc.balanceOf(owner), OWNER_FUNDS);
    }

    function testFuzz_neverSendsToAnAddressOtherThanTheRulesRecipient(
        address recipient_,
        uint16 bps_,
        uint256 observed_,
        bytes32 key_
    ) public {
        vm.assume(recipient_ != address(0) && recipient_ != address(executor) && recipient_ != address(usdc));
        vm.assume(recipient_ != owner);
        bps_ = uint16(bound(bps_, 1, 10_000));
        observed_ = bound(observed_, 0, 2_000 * ONE_USDC);
        savings = recipient_;
        uint256 ruleId = _create(_percentRule(bps_));
        vm.recordLogs();
        _deliver(ruleId, observed_, key_);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        uint256 moved;
        for (uint256 i; i < logs.length; ++i) {
            if (logs[i].emitter != address(usdc) || logs[i].topics[0] != TRANSFER_EVENT) continue;
            assertEq(address(uint160(uint256(logs[i].topics[1]))), owner, "funds left from a non-owner");
            assertEq(address(uint160(uint256(logs[i].topics[2]))), recipient_, "funds sent to a non-recipient");
            moved += abi.decode(logs[i].data, (uint256));
        }
        assertEq(usdc.balanceOf(recipient_), moved);
        assertEq(usdc.balanceOf(owner), OWNER_FUNDS - moved);
        assertLe(moved, 100 * ONE_USDC);
    }

    function _expectRefusal(uint256 ruleId_, bytes32 key_, uint8 reason_) internal {
        vm.expectEmit(address(executor));
        emit RuleRefused(ruleId_, key_, reason_);
    }
}
