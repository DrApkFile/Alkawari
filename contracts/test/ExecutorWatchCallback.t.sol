// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { AbstractCallback } from "@reactive/src/base/AbstractCallback.sol";
import { AbstractPayer } from "@reactive/src/base/AbstractPayer.sol";
import { AlkawariFixture } from "./AlkawariFixture.sol";
import { IAlkawariExecutorEvents } from "../src/IAlkawari.sol";
import { RefusalReason, RuleInput } from "../src/AlkawariTypes.sol";

contract ExecutorWatchCallbackTest is AlkawariFixture, IAlkawariExecutorEvents {
    bytes32 internal constant KEY = keccak256("approval-1");
    uint256 internal constant APPROVED = 3_000_000;

    address internal spender = makeAddr("spender");

    function test_W00_onWatchEmitsWatchedWithTheSpenderValueAndOriginAndCountsARun() public {
        uint256 ruleId = _create(_approvalWatch(ONE_USDC));
        uint256 ownerBefore = usdc.balanceOf(owner);
        vm.expectEmit(address(executor));
        emit Watched(ruleId, KEY, spender, APPROVED, KEY);
        _deliverWatch(ruleId, KEY, spender, APPROVED);
        assertEq(executor.getRule(ruleId).runs, 1);
        assertTrue(executor.usedTriggerKey(ruleId, KEY));
        assertEq(usdc.balanceOf(owner), ownerBefore);
    }

    function test_W11_onWatchRefusesAMoneyRuleWithWrongEntryAndMovesNothing() public {
        uint256 ruleId = _create(_fixedRule(ONE_USDC));
        _expectWatchRefusal(ruleId, KEY, RefusalReason.WRONG_ENTRY);
        assertEq(usdc.balanceOf(savings), 0);
        assertEq(usdc.balanceOf(owner), OWNER_FUNDS);
        assertEq(executor.getRule(ruleId).runs, 0);
        assertTrue(executor.usedTriggerKey(ruleId, KEY));
    }

    function test_W11_onWatchRefusesANotifyRuleOnAPaymentTriggerWithWrongEntry() public {
        uint256 ruleId = _create(_notifyRule());
        _expectWatchRefusal(ruleId, KEY, RefusalReason.WRONG_ENTRY);
        assertEq(executor.getRule(ruleId).runs, 0);
    }

    function test_W12_onWatchRefusesAReplayedTriggerKey() public {
        uint256 ruleId = _create(_approvalWatch(0));
        _deliverWatch(ruleId, KEY, spender, APPROVED);
        _expectWatchRefusal(ruleId, KEY, RefusalReason.REPLAYED_TRIGGER);
        assertEq(executor.getRule(ruleId).runs, 1);
    }

    function test_W20_onWatchRefusesUnknownCancelledPausedExpiredAndExhaustedRules() public {
        _expectWatchRefusal(77, KEY, RefusalReason.RULE_NOT_FOUND);
        uint256 cancelled = _create(_approvalWatch(0));
        vm.prank(owner);
        executor.cancelRule(cancelled);
        _expectWatchRefusal(cancelled, KEY, RefusalReason.RULE_CANCELLED);
        uint256 paused = _create(_approvalWatch(1));
        vm.prank(owner);
        executor.pauseRule(paused);
        _expectWatchRefusal(paused, KEY, RefusalReason.RULE_PAUSED);
        RuleInput memory once = _approvalWatch(2);
        once.maxRuns = 1;
        uint256 exhausted = _create(once);
        _deliverWatch(exhausted, KEY, spender, APPROVED);
        _expectWatchRefusal(exhausted, keccak256("approval-2"), RefusalReason.RUN_LIMIT);
        uint256 expiring = _create(_approvalWatch(3));
        vm.warp(executor.getRule(expiring).expiresAt);
        _expectWatchRefusal(expiring, KEY, RefusalReason.RULE_EXPIRED);
    }

    function test_W21_onWatchRejectsACallerThatIsNotTheProxyAndAnotherReactiveContract() public {
        uint256 ruleId = _create(_approvalWatch(0));
        address attacker = makeAddr("attacker");
        vm.prank(attacker);
        vm.expectRevert(abi.encodeWithSelector(AbstractPayer.NotAuthorized.selector, attacker, address(proxy)));
        executor.onWatch(address(engine), ruleId, KEY, spender, APPROVED, KEY);
        address impostor = makeAddr("impostorReactive");
        vm.prank(address(proxy));
        vm.expectRevert(abi.encodeWithSelector(AbstractCallback.CallbackNotAuthorized.selector, impostor, address(engine)));
        executor.onWatch(impostor, ruleId, KEY, spender, APPROVED, KEY);
    }

    function test_W22_onTriggerForAWatchRuleRunsAsANotifyAndMovesNothing() public {
        uint256 ruleId = _create(_approvalWatch(0));
        vm.expectEmit(address(executor));
        emit Alert(ruleId, KEY, APPROVED);
        _deliver(ruleId, APPROVED, KEY);
        assertEq(usdc.balanceOf(owner), OWNER_FUNDS);
        assertEq(executor.getRule(ruleId).spentInDay, 0);
    }

    function _expectWatchRefusal(uint256 ruleId_, bytes32 key_, uint8 reason_) private {
        vm.expectEmit(address(executor));
        emit RuleRefused(ruleId_, key_, reason_);
        _deliverWatch(ruleId_, key_, spender, APPROVED);
    }
}
