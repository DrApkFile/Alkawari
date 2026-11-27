// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { AbstractCallback } from "@reactive/src/base/AbstractCallback.sol";
import { AbstractPayer } from "@reactive/src/base/AbstractPayer.sol";
import { AlkawariFixture } from "./AlkawariFixture.sol";
import { ExecutorRuleBook } from "../src/ExecutorRuleBook.sol";
import { IAlkawariExecutorEvents } from "../src/IAlkawari.sol";
import { RefusalReason, RuleInput } from "../src/AlkawariTypes.sol";

contract ExecutorCallbackTest is AlkawariFixture, IAlkawariExecutorEvents {
    bytes32 internal constant KEY = keccak256("trigger-1");

    function test_rejectsACallbackFromTheProxyCarryingAnotherReactiveContractsAddress() public {
        uint256 ruleId = _create(_percentRule(1000));
        address impostor = makeAddr("impostorReactive");
        vm.prank(address(proxy));
        vm.expectRevert(abi.encodeWithSelector(AbstractCallback.CallbackNotAuthorized.selector, impostor, address(engine)));
        executor.onTrigger(impostor, ruleId, 100 * ONE_USDC, KEY);
    }

    function test_rejectsACallbackWithTheRightReactiveAddressFromACallerThatIsNotTheProxy() public {
        uint256 ruleId = _create(_percentRule(1000));
        address attacker = makeAddr("attacker");
        vm.prank(attacker);
        vm.expectRevert(abi.encodeWithSelector(AbstractPayer.NotAuthorized.selector, attacker, address(proxy)));
        executor.onTrigger(address(engine), ruleId, 100 * ONE_USDC, KEY);
    }

    function test_sendsThePercentOfTheObservedAmountToTheRecipient() public {
        uint256 ruleId = _create(_percentRule(1000));
        vm.expectEmit(address(executor));
        emit RuleExecuted(ruleId, KEY, 25 * ONE_USDC);
        _deliver(ruleId, 250 * ONE_USDC, KEY);
        assertEq(usdc.balanceOf(savings), 25 * ONE_USDC);
        assertEq(usdc.balanceOf(owner), OWNER_FUNDS - 25 * ONE_USDC);
    }

    function test_refusesWithRuleNotFoundForAnUnknownRule() public {
        _expectRefusal(42, KEY, RefusalReason.RULE_NOT_FOUND);
        _deliver(42, ONE_USDC, KEY);
    }

    function test_refusesAndRecordsPerRunCapWhenTheComputedAmountExceedsThePerRunCap() public {
        uint256 ruleId = _create(_percentRule(5000));
        _expectRefusal(ruleId, KEY, RefusalReason.PER_RUN_CAP);
        _deliver(ruleId, 200 * ONE_USDC + 2, KEY);
        assertEq(usdc.balanceOf(savings), 0);
        assertTrue(executor.usedTriggerKey(ruleId, KEY));
    }

    function test_refusesATriggerReplayedForTheSameRule() public {
        uint256 ruleId = _create(_fixedRule(ONE_USDC));
        _deliver(ruleId, 10 * ONE_USDC, KEY);
        _expectRefusal(ruleId, KEY, RefusalReason.REPLAYED_TRIGGER);
        _deliver(ruleId, 10 * ONE_USDC, KEY);
        assertEq(usdc.balanceOf(savings), ONE_USDC);
    }

    function test_refusesWithRulePausedAfterPauseAndExecutesAgainAfterResume() public {
        uint256 ruleId = _create(_fixedRule(ONE_USDC));
        vm.prank(owner);
        executor.pauseRule(ruleId);
        _expectRefusal(ruleId, keccak256("a"), RefusalReason.RULE_PAUSED);
        _deliver(ruleId, 10 * ONE_USDC, keccak256("a"));
        vm.prank(owner);
        executor.resumeRule(ruleId);
        vm.expectEmit(address(executor));
        emit RuleExecuted(ruleId, keccak256("b"), ONE_USDC);
        _deliver(ruleId, 10 * ONE_USDC, keccak256("b"));
        assertEq(usdc.balanceOf(savings), ONE_USDC);
    }

    function test_refusesWithRuleCancelledAndAllowsNoTransitionOutOfCancelled() public {
        uint256 ruleId = _create(_fixedRule(ONE_USDC));
        vm.startPrank(owner);
        executor.cancelRule(ruleId);
        vm.expectRevert(ExecutorRuleBook.RuleIsCancelled.selector);
        executor.pauseRule(ruleId);
        vm.expectRevert(ExecutorRuleBook.RuleIsCancelled.selector);
        executor.cancelRule(ruleId);
        vm.stopPrank();
        _expectRefusal(ruleId, KEY, RefusalReason.RULE_CANCELLED);
        _deliver(ruleId, 10 * ONE_USDC, KEY);
    }

    function test_onlyTheOwnerCanPauseOrCancelALiveRule() public {
        uint256 ruleId = _create(_fixedRule(ONE_USDC));
        vm.startPrank(makeAddr("stranger"));
        vm.expectRevert(ExecutorRuleBook.NotRuleOwner.selector);
        executor.pauseRule(ruleId);
        vm.expectRevert(ExecutorRuleBook.NotRuleOwner.selector);
        executor.cancelRule(ruleId);
        vm.stopPrank();
    }

    function test_A06_refusesWithRuleExpiredOnceBlockTimestampReachesExpiryAndAnyoneMayThenCancel() public {
        uint256 ruleId = _create(_fixedRule(ONE_USDC));
        vm.roll(block.number + 50_000_000);
        _deliver(ruleId, 10 * ONE_USDC, keccak256("a"));
        assertEq(usdc.balanceOf(savings), ONE_USDC);
        vm.warp(START_TIME + THIRTY_DAYS);
        _expectRefusal(ruleId, keccak256("b"), RefusalReason.RULE_EXPIRED);
        _deliver(ruleId, 10 * ONE_USDC, keccak256("b"));
        vm.prank(makeAddr("stranger"));
        executor.cancelRule(ruleId);
        assertTrue(executor.getRule(ruleId).cancelled);
    }

    function test_refusesWithRunLimitAfterMaxRuns() public {
        RuleInput memory input = _fixedRule(ONE_USDC);
        input.maxRuns = 1;
        uint256 ruleId = _create(input);
        _deliver(ruleId, 10 * ONE_USDC, keccak256("a"));
        _expectRefusal(ruleId, keccak256("b"), RefusalReason.RUN_LIMIT);
        _deliver(ruleId, 10 * ONE_USDC, keccak256("b"));
    }

    function _expectRefusal(uint256 ruleId_, bytes32 key_, uint8 reason_) internal {
        vm.expectEmit(address(executor));
        emit RuleRefused(ruleId_, key_, reason_);
    }
}
