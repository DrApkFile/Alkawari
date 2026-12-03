// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { AlkawariFixture } from "./AlkawariFixture.sol";
import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { AlkawariExecutor } from "../src/AlkawariExecutor.sol";
import { Environment } from "../src/AlkawariLimits.sol";
import { ExecutorConfig } from "../src/ExecutorConfig.sol";
import { IAlkawariExecutorEvents } from "../src/IAlkawari.sol";
import { REACTIVE_IGNORE_TOPIC, RuleView, RuleInput, TriggerKind, TriggerTokenConfig } from "../src/AlkawariTypes.sol";

contract ExecutorCreateRuleTest is AlkawariFixture, IAlkawariExecutorEvents {
    function test_storesRuleAndEmitsRuleCreatedWithOwnerAsTransferRecipientTopic() public {
        RuleInput memory input = _percentRule(1000);
        vm.expectEmit(address(executor));
        emit RuleCreated(
            1, owner, TriggerKind.TOKEN_RECEIVED, BASE_SEPOLIA, triggerTokenOnBase, REACTIVE_IGNORE_TOPIC,
            uint256(uint160(owner)), ONE_USDC, 0, 0, input.expiresAt
        );
        uint256 ruleId = _create(input);
        RuleView memory rule = executor.getRule(ruleId);
        assertEq(rule.owner, owner);
        assertEq(rule.recipient, savings);
        assertEq(rule.percentBps, 1000);
    }

    function test_emitsFirstRunAtCreatePlusIntervalForScheduleRules() public {
        vm.expectEmit(address(executor));
        RuleInput memory input = _scheduleRule(600, ONE_USDC);
        emit RuleCreated(
            1, owner, TriggerKind.SCHEDULE, 0, address(0), 0, 0, 0, 600, uint64(block.timestamp) + 600, input.expiresAt
        );
        _create(input);
    }

    function test_revertsCreateRuleWithLoopRiskWhenTheActionWouldReFireItsOwnTrigger() public {
        RuleInput memory input = _fixedRule(5 * ONE_USDC);
        input.triggerChainId = block.chainid;
        input.triggerToken = address(usdc);
        input.recipient = owner;
        vm.prank(owner);
        vm.expectRevert(ExecutorConfig.LoopRisk.selector);
        executor.createRule(input);
    }

    function test_allowsSameChainSameTokenTriggerWhenRecipientIsNotTheOwner() public {
        RuleInput memory input = _fixedRule(5 * ONE_USDC);
        input.triggerChainId = block.chainid;
        input.triggerToken = address(usdc);
        assertEq(_create(input), 1);
    }

    function test_revertsTokenNotAllowedForUnlistedActionOrTriggerToken() public {
        RuleInput memory badAction = _fixedRule(ONE_USDC);
        badAction.actionToken = makeAddr("otherToken");
        _expectCreateRevert(badAction, ExecutorConfig.TokenNotAllowed.selector);
        RuleInput memory badTrigger = _fixedRule(ONE_USDC);
        badTrigger.triggerChainId = 1301;
        _expectCreateRevert(badTrigger, ExecutorConfig.TokenNotAllowed.selector);
    }

    function test_revertsRecipientInvalidForZeroExecutorOrTokenAddress() public {
        address[3] memory bad = [address(0), address(executor), address(usdc)];
        for (uint256 i; i < bad.length; ++i) {
            RuleInput memory input = _fixedRule(ONE_USDC);
            input.recipient = bad[i];
            _expectCreateRevert(input, ExecutorConfig.RecipientInvalid.selector);
        }
    }

    function test_revertsLimitAboveMaxAbovePerDayMaxOrPerRunAbovePerDayOrFixedAbovePerRun() public {
        RuleInput memory overDay = _fixedRule(ONE_USDC);
        overDay.perDay = 1000 * ONE_USDC + 1;
        _expectCreateRevert(overDay, ExecutorConfig.LimitAboveMax.selector);
        RuleInput memory runOverDay = _fixedRule(ONE_USDC);
        runOverDay.perRun = runOverDay.perDay + 1;
        _expectCreateRevert(runOverDay, ExecutorConfig.LimitAboveMax.selector);
        _expectCreateRevert(_fixedRule(100 * ONE_USDC + 1), ExecutorConfig.LimitAboveMax.selector);
    }

    function test_revertsLimitInvalidForZeroCapsOnMoneyRulesAndNonZeroCapsOnNotify() public {
        RuleInput memory zeroCap = _fixedRule(ONE_USDC);
        zeroCap.perRun = 0;
        _expectCreateRevert(zeroCap, ExecutorConfig.LimitInvalid.selector);
        RuleInput memory notifyWithCap = _notifyRule();
        notifyWithCap.perDay = ONE_USDC;
        _expectCreateRevert(notifyWithCap, ExecutorConfig.LimitInvalid.selector);
    }

    function test_revertsPercentInvalidOutsideOneToTenThousandBps() public {
        _expectCreateRevert(_percentRule(0), ExecutorConfig.PercentInvalid.selector);
        _expectCreateRevert(_percentRule(10_001), ExecutorConfig.PercentInvalid.selector);
    }

    function test_revertsScheduleTooFrequentBelowTestnetMinimum() public {
        _expectCreateRevert(_scheduleRule(TESTNET_MIN_SCHEDULE - 1, ONE_USDC), ExecutorConfig.ScheduleTooFrequent.selector);
        assertEq(_create(_scheduleRule(TESTNET_MIN_SCHEDULE, ONE_USDC)), 1);
    }

    function test_revertsIncompatibleBlocksForAPercentOfAScheduleTrigger() public {
        RuleInput memory onSchedule = _scheduleRule(600, 0);
        onSchedule.actionKind = 1;
        onSchedule.percentBps = 100;
        _expectCreateRevert(onSchedule, ExecutorConfig.IncompatibleBlocks.selector);
    }

    function test_revertsExpiryInvalidForAnExpiryNotInTheFuture() public {
        RuleInput memory input = _fixedRule(ONE_USDC);
        input.expiresAt = uint64(block.timestamp);
        _expectCreateRevert(input, ExecutorConfig.ExpiryInvalid.selector);
    }

    function test_revertsCapacityReachedOnTheNinthRuleForOneSubscriptionAndFreesASlotOnCancel() public {
        for (uint256 i; i < 8; ++i) {
            _create(_fixedRule(ONE_USDC));
        }
        _expectCreateRevert(_fixedRule(ONE_USDC), ExecutorConfig.CapacityReached.selector);
        vm.prank(owner);
        executor.cancelRule(3);
        assertEq(_create(_fixedRule(ONE_USDC)), 9);
    }

    function test_revertsCapacityReachedOnTheNinthScheduleRuleAcrossOwners() public {
        for (uint256 i; i < 8; ++i) {
            _createAs(executor, _scheduleOwner(i / 2), _scheduleRule(600, ONE_USDC));
        }
        address fifthOwner = _scheduleOwner(4);
        vm.prank(fifthOwner);
        vm.expectRevert(ExecutorConfig.CapacityReached.selector);
        executor.createRule(_scheduleRule(600, ONE_USDC));
    }

    function test_D10_revertsCapacityReachedOnAThirdScheduleRuleFromOneOwnerWhileASecondOwnerCanStillCreate() public {
        _create(_scheduleRule(600, ONE_USDC));
        _create(_scheduleRule(600, ONE_USDC));
        _expectCreateRevert(_scheduleRule(600, ONE_USDC), ExecutorConfig.CapacityReached.selector);
        assertEq(_createAs(executor, _scheduleOwner(1), _scheduleRule(600, ONE_USDC)), 3);
    }

    function test_D10_freesAnOwnersScheduleSlotWhenOneOfTheirScheduleRulesIsCancelled() public {
        uint256 first = _create(_scheduleRule(600, ONE_USDC));
        _create(_scheduleRule(600, ONE_USDC));
        vm.prank(owner);
        executor.cancelRule(first);
        assertEq(_create(_scheduleRule(600, ONE_USDC)), 3);
    }

    function test_D10_revertsLimitAboveMaxForAScheduleRuleExpiringAfterSevenDaysOnTestnet() public {
        RuleInput memory input = _scheduleRule(600, ONE_USDC);
        input.expiresAt = uint64(block.timestamp) + SEVEN_DAYS + 1;
        _expectCreateRevert(input, ExecutorConfig.LimitAboveMax.selector);
        input.expiresAt = uint64(block.timestamp) + SEVEN_DAYS;
        assertEq(_create(input), 1);
        assertEq(_create(_fixedRule(ONE_USDC)), 2);
    }

    function test_D10_mainnetExecutorAllowsTwoScheduleRulesPerOwnerExpiringWithinFourteenDays() public {
        AlkawariExecutor mainnet = new AlkawariExecutor(
            IPayable(payable(address(proxy))), address(engine), Environment.Mainnet, new address[](0),
            new TriggerTokenConfig[](0)
        );
        assertEq(mainnet.maxScheduleRulesPerOwner(), 2);
        assertEq(mainnet.maxScheduleExpirySeconds(), 14 days);
        assertEq(executor.maxScheduleExpirySeconds(), 7 days);
    }

    function _expectCreateRevert(RuleInput memory input_, bytes4 selector_) private {
        vm.prank(owner);
        vm.expectRevert(selector_);
        executor.createRule(input_);
    }
}
