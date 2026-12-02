// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { AlkawariFixture } from "./AlkawariFixture.sol";
import { ExecutorConfig } from "../src/ExecutorConfig.sol";
import { ExecutorRuleBook } from "../src/ExecutorRuleBook.sol";
import { IAlkawariExecutorEvents } from "../src/IAlkawari.sol";
import { ActionKind, RefusalReason, RuleInput } from "../src/AlkawariTypes.sol";

contract ExecutorBoundariesTest is AlkawariFixture, IAlkawariExecutorEvents {
    uint256 internal constant TESTNET_PRODUCT_MAX = 1000;

    function test_revertsTriggerInvalidForAPaymentTriggerThatAlsoHasAnInterval() public {
        RuleInput memory input = _fixedRule(ONE_USDC);
        input.everySeconds = TESTNET_MIN_SCHEDULE;
        _expectCreateRevert(input, ExecutorConfig.TriggerInvalid.selector);
    }

    function test_revertsTriggerInvalidForAScheduleCarryingAnyOnePaymentTriggerField() public {
        RuleInput memory withChain = _scheduleRule(600, ONE_USDC);
        withChain.triggerChainId = BASE_SEPOLIA;
        _expectCreateRevert(withChain, ExecutorConfig.TriggerInvalid.selector);
        RuleInput memory withToken = _scheduleRule(600, ONE_USDC);
        withToken.triggerToken = triggerTokenOnBase;
        _expectCreateRevert(withToken, ExecutorConfig.TriggerInvalid.selector);
        RuleInput memory withMinimum = _scheduleRule(600, ONE_USDC);
        withMinimum.minAmount = ONE_USDC;
        _expectCreateRevert(withMinimum, ExecutorConfig.TriggerInvalid.selector);
    }

    function test_revertsActionInvalidForANotifyRuleCarryingAnyOneSendField() public {
        RuleInput memory withToken = _notifyRule();
        withToken.actionToken = address(usdc);
        _expectCreateRevert(withToken, ExecutorConfig.ActionInvalid.selector);
        RuleInput memory withRecipient = _notifyRule();
        withRecipient.recipient = savings;
        _expectCreateRevert(withRecipient, ExecutorConfig.ActionInvalid.selector);
        RuleInput memory withAmount = _notifyRule();
        withAmount.amount = ONE_USDC;
        _expectCreateRevert(withAmount, ExecutorConfig.ActionInvalid.selector);
        RuleInput memory withPercent = _notifyRule();
        withPercent.percentBps = 100;
        _expectCreateRevert(withPercent, ExecutorConfig.ActionInvalid.selector);
    }

    function test_revertsAmountInvalidForAFixedSendOfZero() public {
        _expectCreateRevert(_fixedRule(0), ExecutorConfig.AmountInvalid.selector);
    }

    function test_revertsActionInvalidForAFixedSendWithAPercentOrAPercentSendWithAnAmount() public {
        RuleInput memory fixedWithPercent = _fixedRule(ONE_USDC);
        fixedWithPercent.percentBps = 100;
        _expectCreateRevert(fixedWithPercent, ExecutorConfig.ActionInvalid.selector);
        RuleInput memory percentWithAmount = _percentRule(100);
        percentWithAmount.amount = ONE_USDC;
        _expectCreateRevert(percentWithAmount, ExecutorConfig.ActionInvalid.selector);
    }

    function test_acceptsCapsExactlyAtTheirBounds() public {
        RuleInput memory input = _fixedRule(ONE_USDC);
        input.perDay = TESTNET_PRODUCT_MAX * ONE_USDC;
        input.perRun = input.perDay;
        input.amount = input.perRun;
        assertEq(_create(input), 1);
        assertEq(_create(_percentRule(10_000)), 2);
        RuleInput memory oneSecond = _fixedRule(ONE_USDC);
        oneSecond.expiresAt = uint64(block.timestamp + 1);
        assertEq(_create(oneSecond), 3);
    }

    function test_executesARunExactlyAtThePerRunCapAndRunsThatFillTheDailyCapExactly() public {
        RuleInput memory input = _percentRule(5000);
        input.perRun = 50 * ONE_USDC;
        input.perDay = 100 * ONE_USDC;
        uint256 ruleId = _create(input);
        _expectExecuted(ruleId, keccak256("a"), 50 * ONE_USDC);
        _deliver(ruleId, 100 * ONE_USDC, keccak256("a"));
        _expectExecuted(ruleId, keccak256("b"), 50 * ONE_USDC);
        _deliver(ruleId, 100 * ONE_USDC, keccak256("b"));
        assertEq(executor.getRule(ruleId).spentInDay, 100 * ONE_USDC);
        _expectRefusal(ruleId, keccak256("c"), RefusalReason.DAILY_CAP);
        _deliver(ruleId, 2, keccak256("c"));
    }

    function test_executesWhenAllowanceAndBalanceEqualTheAmountExactly() public {
        uint256 ruleId = _create(_fixedRule(5 * ONE_USDC));
        vm.startPrank(owner);
        usdc.approve(address(executor), 5 * ONE_USDC);
        usdc.transfer(makeAddr("elsewhere"), OWNER_FUNDS - 5 * ONE_USDC);
        vm.stopPrank();
        _expectExecuted(ruleId, keccak256("a"), 5 * ONE_USDC);
        _deliver(ruleId, 0, keccak256("a"));
        assertEq(usdc.balanceOf(owner), 0);
    }

    function test_runsExactlyMaxRunsTimesThenRefusesWithRunLimit() public {
        RuleInput memory input = _fixedRule(ONE_USDC);
        input.maxRuns = 2;
        uint256 ruleId = _create(input);
        _deliver(ruleId, 0, keccak256("a"));
        _deliver(ruleId, 0, keccak256("b"));
        _expectRefusal(ruleId, keccak256("c"), RefusalReason.RUN_LIMIT);
        _deliver(ruleId, 0, keccak256("c"));
        assertEq(usdc.balanceOf(savings), 2 * ONE_USDC);
    }

    function test_countsNotifyRunsAgainstMaxRuns() public {
        RuleInput memory input = _notifyRule();
        input.maxRuns = 1;
        uint256 ruleId = _create(input);
        _deliver(ruleId, ONE_USDC, keccak256("a"));
        assertEq(executor.getRule(ruleId).runs, 1);
        _expectRefusal(ruleId, keccak256("b"), RefusalReason.RUN_LIMIT);
        _deliver(ruleId, ONE_USDC, keccak256("b"));
    }

    function test_percentKeepsTheRemainderBelowTenThousandBaseUnits() public {
        uint256 ruleId = _create(_percentRule(2500));
        _expectExecuted(ruleId, keccak256("a"), 2_500_002);
        _deliver(ruleId, 10_000_009, keccak256("a"));
    }

    function test_revertsRuleStateUnchangedWhenPausingAPausedRuleOrResumingAnActiveOne() public {
        uint256 ruleId = _create(_fixedRule(ONE_USDC));
        vm.startPrank(owner);
        vm.expectRevert(ExecutorRuleBook.RuleStateUnchanged.selector);
        executor.resumeRule(ruleId);
        executor.pauseRule(ruleId);
        vm.expectRevert(ExecutorRuleBook.RuleStateUnchanged.selector);
        executor.pauseRule(ruleId);
        vm.stopPrank();
    }

    function test_strangerCannotCancelALiveRuleButTheOwnerCan() public {
        uint256 ruleId = _create(_fixedRule(ONE_USDC));
        vm.prank(makeAddr("stranger"));
        vm.expectRevert(ExecutorRuleBook.NotRuleOwner.selector);
        executor.cancelRule(ruleId);
        vm.prank(owner);
        executor.cancelRule(ruleId);
        assertEq(executor.activeOnSubscription(executor.getRule(ruleId).subscriptionKey), 0);
    }

    function test_storesTheFixedAmountAndCapsExactlyAsGiven() public {
        RuleInput memory input = _fixedRule(3 * ONE_USDC);
        input.perRun = 7 * ONE_USDC;
        input.perDay = 11 * ONE_USDC;
        uint256 ruleId = _create(input);
        assertEq(executor.getRule(ruleId).amount, 3 * ONE_USDC);
        assertEq(executor.getRule(ruleId).perRun, 7 * ONE_USDC);
        assertEq(executor.getRule(ruleId).perDay, 11 * ONE_USDC);
        assertEq(uint256(executor.getRule(ruleId).actionKind), uint256(ActionKind.SEND_FIXED));
    }

    function _expectCreateRevert(RuleInput memory input_, bytes4 selector_) private {
        vm.prank(owner);
        vm.expectRevert(selector_);
        executor.createRule(input_);
    }

    function _expectExecuted(uint256 ruleId_, bytes32 key_, uint256 amount_) private {
        vm.expectEmit(address(executor));
        emit RuleExecuted(ruleId_, key_, amount_);
    }

    function _expectRefusal(uint256 ruleId_, bytes32 key_, uint8 reason_) private {
        vm.expectEmit(address(executor));
        emit RuleRefused(ruleId_, key_, reason_);
    }
}
