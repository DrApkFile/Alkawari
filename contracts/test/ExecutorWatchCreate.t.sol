// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { AlkawariFixture } from "./AlkawariFixture.sol";
import { AlkawariExecutor } from "../src/AlkawariExecutor.sol";
import { AlkawariLimits, Environment } from "../src/AlkawariLimits.sol";
import { ExecutorConfig } from "../src/ExecutorConfig.sol";
import { IAlkawariExecutorEvents } from "../src/IAlkawari.sol";
import {
    ActionKind, REACTIVE_IGNORE_TOPIC, RuleInput, RuleView, TriggerKind, TriggerTokenConfig
} from "../src/AlkawariTypes.sol";

contract ExecutorWatchCreateTest is AlkawariFixture {
    uint256 internal constant WATCH_LIMIT = AlkawariLimits.TESTNET_MAX_WATCH_RULES_PER_OWNER;

    function test_W00_createsAnApprovalWatchWithTheOwnerAsTopic1AndAnOwnerScopedKey() public {
        RuleInput memory input = _approvalWatch(2 * ONE_USDC);
        vm.expectEmit(true, true, true, true, address(executor));
        emit IAlkawariExecutorEvents.RuleCreated(
            1, owner, TriggerKind.APPROVAL_GIVEN, block.chainid, address(usdc), uint256(uint160(owner)),
            REACTIVE_IGNORE_TOPIC, 2 * ONE_USDC, 0, 0, input.expiresAt
        );
        uint256 ruleId = _create(input);
        bytes32 expected = keccak256(abi.encode(TriggerKind.APPROVAL_GIVEN, block.chainid, address(usdc), owner));
        assertEq(executor.getRule(ruleId).subscriptionKey, expected);
        assertEq(engine.watchKeyFor(TriggerKind.APPROVAL_GIVEN, block.chainid, address(usdc), uint160(owner)), expected);
        assertEq(executor.activeWatchesByOwner(owner), 1);
    }

    function test_W07_revertsAlertOnlyTriggerForEveryMoneyActionOnAnApprovalWatch() public {
        RuleInput memory fixedOnWatch = _fixedRule(ONE_USDC);
        _asApprovalTrigger(fixedOnWatch);
        _expectCreateReverts(fixedOnWatch, ExecutorConfig.AlertOnlyTrigger.selector);
        RuleInput memory percentOnWatch = _percentRule(1000);
        _asApprovalTrigger(percentOnWatch);
        _expectCreateReverts(percentOnWatch, ExecutorConfig.AlertOnlyTrigger.selector);
        RuleInput memory unknownAction = _approvalWatch(0);
        unknownAction.actionKind = 9;
        _expectCreateReverts(unknownAction, ExecutorConfig.AlertOnlyTrigger.selector);
    }

    function test_W08_revertsWatchCrossChainForAnApprovalOnAnotherChain() public {
        RuleInput memory input = _approvalWatch(0);
        input.triggerChainId = BASE_SEPOLIA;
        input.triggerToken = triggerTokenOnBase;
        _expectCreateReverts(input, ExecutorConfig.WatchCrossChain.selector);
        input.triggerToken = address(usdc);
        _expectCreateReverts(input, ExecutorConfig.WatchCrossChain.selector);
    }

    function test_W16_revertsTriggerInvalidForAnApprovalWatchWithAnInterval() public {
        RuleInput memory input = _approvalWatch(0);
        input.everySeconds = TESTNET_MIN_SCHEDULE;
        _expectCreateReverts(input, ExecutorConfig.TriggerInvalid.selector);
    }

    function test_W17_revertsTokenNotAllowedForAnApprovalWatchOnATokenThatIsNotAnActionToken() public {
        RuleInput memory input = _approvalWatch(0);
        input.triggerToken = makeAddr("otherToken");
        _expectCreateReverts(input, ExecutorConfig.TokenNotAllowed.selector);
    }

    function test_W13_revertsCapacityReachedOnAFifthWatchFromOneOwnerWhileAnotherOwnerCanCreate() public {
        for (uint256 i; i < WATCH_LIMIT; ++i) {
            _create(_approvalWatch(i));
        }
        _expectCreateReverts(_approvalWatch(WATCH_LIMIT), ExecutorConfig.CapacityReached.selector);
        _createAs(executor, makeAddr("otherOwner"), _approvalWatch(0));
        _create(_notifyRule());
        assertEq(executor.activeWatchesByOwner(owner), WATCH_LIMIT);
    }

    function test_W14_freesAnOwnersWatchSlotWhenOneOfTheirWatchesIsCancelled() public {
        uint256 first = _create(_approvalWatch(0));
        for (uint256 i = 1; i < WATCH_LIMIT; ++i) {
            _create(_approvalWatch(i));
        }
        vm.prank(owner);
        executor.cancelRule(first);
        assertEq(executor.activeWatchesByOwner(owner), WATCH_LIMIT - 1);
        _create(_approvalWatch(WATCH_LIMIT));
        assertEq(executor.activeWatchesByOwner(owner), WATCH_LIMIT);
    }

    function test_W18_watchRulesDoNotCountAgainstTheScheduleCapOrTheReverse() public {
        _create(_scheduleRule(TESTNET_MIN_SCHEDULE, ONE_USDC));
        _create(_approvalWatch(0));
        assertEq(executor.activeSchedulesByOwner(owner), 1);
        assertEq(executor.activeWatchesByOwner(owner), 1);
    }

    function test_W19_refusesATriggerTokenConfigWhoseChainIdDoesNotFitSixtyFourBits() public {
        address[] memory actionTokens = new address[](1);
        actionTokens[0] = address(usdc);
        TriggerTokenConfig[] memory triggerTokens = new TriggerTokenConfig[](1);
        uint256 hugeChain = uint256(type(uint64).max) + 1;
        triggerTokens[0] = TriggerTokenConfig(hugeChain, makeAddr("t"), address(usdc), USDC_DECIMALS);
        vm.expectRevert(ExecutorConfig.TokenNotAllowed.selector);
        new AlkawariExecutor(IPayable(payable(address(proxy))), address(engine), Environment.Testnet, actionTokens, triggerTokens);
    }

    function test_W15_getRuleReturnsEveryInputFieldForEachTriggerKind() public {
        _assertRoundTrip(_approvalWatch(3 * ONE_USDC));
        _assertRoundTrip(_percentRule(1234));
        _assertRoundTrip(_fixedRule(5 * ONE_USDC));
        _assertRoundTrip(_notifyRule());
        vm.warp(block.timestamp + 77);
        _assertRoundTrip(_scheduleRule(TESTNET_MIN_SCHEDULE + 5, ONE_USDC));
    }

    function testFuzz_W15_getRuleReturnsTheStoredFixedRuleExactly(uint256 amount_, uint32 maxRuns_, uint256 minAmount_)
        public
    {
        RuleInput memory input = _fixedRule(bound(amount_, 1, 100 * ONE_USDC));
        input.maxRuns = maxRuns_;
        input.minAmount = minAmount_;
        _assertRoundTrip(input);
    }

    function _assertRoundTrip(RuleInput memory input_) private {
        uint256 ruleId = _create(input_);
        RuleView memory got = executor.getRule(ruleId);
        assertEq(got.owner, owner);
        assertEq(got.triggerKind, input_.triggerKind);
        assertEq(got.triggerChainId, input_.triggerChainId);
        assertEq(got.triggerContract, input_.triggerToken);
        assertEq(got.minAmount, input_.minAmount);
        assertEq(got.everySeconds, input_.everySeconds);
        assertEq(got.actionKind, input_.actionKind);
        assertEq(got.actionToken, input_.actionToken);
        assertEq(got.recipient, input_.recipient);
        assertEq(got.amount, input_.amount);
        assertEq(got.percentBps, input_.percentBps);
        assertEq(got.perRun, input_.perRun);
        assertEq(got.perDay, input_.perDay);
        assertEq(got.expiresAt, input_.expiresAt);
        assertEq(got.maxRuns, input_.maxRuns);
        assertEq(got.createdAt, block.timestamp);
        bool isSchedule = input_.triggerKind == TriggerKind.SCHEDULE;
        assertEq(got.firstRunAt, isSchedule ? block.timestamp + input_.everySeconds : 0);
        assertFalse(got.paused || got.cancelled);
        assertEq(got.runs + got.dayIndex + got.spentInDay, 0);
    }

    function _asApprovalTrigger(RuleInput memory input_) private view {
        input_.triggerKind = TriggerKind.APPROVAL_GIVEN;
        input_.triggerChainId = block.chainid;
        input_.triggerToken = address(usdc);
        input_.minAmount = 0;
        assertTrue(input_.actionKind != ActionKind.NOTIFY);
    }

    function _expectCreateReverts(RuleInput memory input_, bytes4 selector_) private {
        vm.prank(owner);
        vm.expectRevert(selector_);
        executor.createRule(input_);
    }
}
