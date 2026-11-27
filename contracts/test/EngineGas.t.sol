// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { console2 } from "forge-std/console2.sol";
import { IReactive } from "@reactive/src/interfaces/IReactive.sol";
import { AlkawariFixture } from "./AlkawariFixture.sol";
import { AlkawariExecutor } from "../src/AlkawariExecutor.sol";
import { RuleInput } from "../src/AlkawariTypes.sol";

contract EngineGasTest is AlkawariFixture {
    uint256 internal constant REACT_GAS_CEILING = 900_000;
    uint256 internal constant MAX_RULES_PER_SUBSCRIPTION = 8;
    uint256 internal constant ENGINE_RULES_PER_SUBSCRIPTION = 16;
    uint256 internal constant MAX_SCHEDULE_RULES_PER_EXECUTOR = 8;
    uint256 internal constant ENGINE_SCHEDULE_RULES = 16;
    uint64 internal constant EVERY = 600;
    uint256 internal constant MAX_EXPIRED_DROPS_PER_REACT = 4;
    uint256 internal constant EXPIRED_PER_EXECUTOR = 2;
    uint256 internal constant LIVE_RULES = 12;

    function test_keepsReactGasUnder900kAtEngineRulesPerSubscriptionAndEngineScheduleRules() public {
        AlkawariExecutor second = _addSecondExecutor();
        for (uint256 i; i < MAX_RULES_PER_SUBSCRIPTION; ++i) {
            _createAndRegister(_fixedRule(ONE_USDC));
            _createAndRegisterOn(second, _fixedRule(ONE_USDC));
        }
        bytes32 key = engine.subscriptionKeyFor(BASE_SEPOLIA, triggerTokenOnBase, uint256(uint160(owner)));
        assertEq(engine.subscriptionSize(key), ENGINE_RULES_PER_SUBSCRIPTION);
        for (uint256 i; i < MAX_SCHEDULE_RULES_PER_EXECUTOR; ++i) {
            address scheduleOwner = _scheduleOwner(i);
            _createAndRegisterAs(executor, scheduleOwner, _scheduleRule(EVERY, ONE_USDC));
            _createAndRegisterAs(second, scheduleOwner, _scheduleRule(EVERY, ONE_USDC));
        }
        assertEq(engine.scheduleCount(), ENGINE_SCHEDULE_RULES);
        IReactive.LogRecord memory transfer = _transferLog(BASE_SEPOLIA, triggerTokenOnBase, owner, 50 * ONE_USDC, 1);
        uint256 fanOutGas = _measuredReact(transfer);
        vm.warp(block.timestamp + EVERY);
        uint256 cronGas = _measuredReact(_cronLog());
        console2.log("react gas, transfer fan-out to 16 rules:", fanOutGas);
        console2.log("react gas, cron tick with 16 due rules:", cronGas);
        assertLt(fanOutGas, REACT_GAS_CEILING);
        assertLt(cronGas, REACT_GAS_CEILING);
    }

    function test_keepsRegistrationAndCancellationReactGasUnder900k() public {
        vm.recordLogs();
        uint256 ruleId = _create(_fixedRule(ONE_USDC));
        uint256 registerGas = _measuredReact(_toRecord(vm.getRecordedLogs()[0]));
        vm.recordLogs();
        vm.prank(owner);
        executor.cancelRule(ruleId);
        uint256 cancelGas = _measuredReact(_toRecord(vm.getRecordedLogs()[0]));
        console2.log("react gas, first RuleCreated (subscribes):", registerGas);
        console2.log("react gas, last RuleCancelled (unsubscribes):", cancelGas);
        assertLt(registerGas, REACT_GAS_CEILING);
        assertLt(cancelGas, REACT_GAS_CEILING);
    }

    function test_D12_keepsReactGasUnder900kWithFourExpiredDropsAndTwelveLiveCallbacksOnBothPaths() public {
        AlkawariExecutor second = _addSecondExecutor();
        RuleInput memory shortTrigger = _fixedRule(ONE_USDC);
        shortTrigger.expiresAt = uint64(block.timestamp + 1 days);
        RuleInput memory shortSchedule = _scheduleRule(EVERY, ONE_USDC);
        shortSchedule.expiresAt = uint64(block.timestamp + 1 days);
        for (uint256 i; i < MAX_RULES_PER_SUBSCRIPTION; ++i) {
            bool expiring = i < EXPIRED_PER_EXECUTOR;
            _createAndRegister(expiring ? shortTrigger : _fixedRule(ONE_USDC));
            _createAndRegisterOn(second, expiring ? shortTrigger : _fixedRule(ONE_USDC));
            address scheduleOwner = _scheduleOwner(i);
            RuleInput memory schedule = expiring ? shortSchedule : _scheduleRule(EVERY, ONE_USDC);
            _createAndRegisterAs(executor, scheduleOwner, schedule);
            _createAndRegisterAs(second, scheduleOwner, schedule);
        }
        bytes32 key = engine.subscriptionKeyFor(BASE_SEPOLIA, triggerTokenOnBase, uint256(uint160(owner)));
        assertEq(engine.subscriptionSize(key), ENGINE_RULES_PER_SUBSCRIPTION);
        assertEq(engine.scheduleCount(), ENGINE_SCHEDULE_RULES);
        vm.warp(block.timestamp + 1 days);
        IReactive.LogRecord memory transfer = _transferLog(BASE_SEPOLIA, triggerTokenOnBase, owner, 50 * ONE_USDC, 1);
        (uint256 fanOutGas, uint256 fanOutCallbacks) = _measuredReactWithCallbacks(transfer);
        (uint256 cronGas, uint256 cronCallbacks) = _measuredReactWithCallbacks(_cronLog());
        console2.log("react gas, 4 expired dropped + 12 live forwarded (transfer):", fanOutGas);
        console2.log("react gas, 4 expired dropped + 12 due forwarded (CRON):", cronGas);
        assertEq(fanOutCallbacks, LIVE_RULES);
        assertEq(cronCallbacks, LIVE_RULES);
        assertEq(engine.subscriptionSize(key), LIVE_RULES);
        assertEq(engine.scheduleCount(), LIVE_RULES);
        assertLt(fanOutGas, REACT_GAS_CEILING);
        assertLt(cronGas, REACT_GAS_CEILING);
    }

    function test_D12_dropsOnlyFourOfSixteenExpiredRefsPerReactAndStaysUnder900k() public {
        AlkawariExecutor second = _addSecondExecutor();
        for (uint256 i; i < MAX_RULES_PER_SUBSCRIPTION; ++i) {
            _createAndRegister(_fixedRule(ONE_USDC));
            _createAndRegisterOn(second, _fixedRule(ONE_USDC));
            address scheduleOwner = _scheduleOwner(i);
            _createAndRegisterAs(executor, scheduleOwner, _scheduleRule(EVERY, ONE_USDC));
            _createAndRegisterAs(second, scheduleOwner, _scheduleRule(EVERY, ONE_USDC));
        }
        vm.warp(block.timestamp + THIRTY_DAYS);
        bytes32 key = engine.subscriptionKeyFor(BASE_SEPOLIA, triggerTokenOnBase, uint256(uint160(owner)));
        (uint256 fanOutGas, uint256 fanOutCallbacks) =
            _measuredReactWithCallbacks(_transferLog(BASE_SEPOLIA, triggerTokenOnBase, owner, 50 * ONE_USDC, 1));
        (uint256 cronGas, uint256 cronCallbacks) = _measuredReactWithCallbacks(_cronLog());
        console2.log("react gas, 16 expired, 4 dropped (transfer):", fanOutGas);
        console2.log("react gas, 16 expired, 4 dropped (CRON):", cronGas);
        assertEq(fanOutCallbacks + cronCallbacks, 0);
        assertEq(engine.subscriptionSize(key), ENGINE_RULES_PER_SUBSCRIPTION - MAX_EXPIRED_DROPS_PER_REACT);
        assertEq(engine.scheduleCount(), ENGINE_SCHEDULE_RULES - MAX_EXPIRED_DROPS_PER_REACT);
        assertLt(fanOutGas, REACT_GAS_CEILING);
        assertLt(cronGas, REACT_GAS_CEILING);
    }

    function _measuredReactWithCallbacks(IReactive.LogRecord memory log_) private returns (uint256 gas_, uint256 callbacks_) {
        vm.recordLogs();
        gas_ = _measuredReact(log_);
        callbacks_ = _callbackRequests(vm.getRecordedLogs()).length;
    }

    function _measuredReact(IReactive.LogRecord memory log_) private returns (uint256 used_) {
        vm.cool(address(engine));
        vm.cool(SYSTEM_ADDRESS);
        vm.prank(SYSTEM_ADDRESS);
        uint256 before = gasleft();
        engine.react(log_);
        used_ = before - gasleft();
    }
}
