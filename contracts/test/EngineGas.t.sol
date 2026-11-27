// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { console2 } from "forge-std/console2.sol";
import { IReactive } from "@reactive/src/interfaces/IReactive.sol";
import { AlkawariFixture } from "./AlkawariFixture.sol";
import { AlkawariExecutor } from "../src/AlkawariExecutor.sol";

contract EngineGasTest is AlkawariFixture {
    uint256 internal constant REACT_GAS_CEILING = 900_000;
    uint256 internal constant MAX_RULES_PER_SUBSCRIPTION = 8;
    uint256 internal constant ENGINE_RULES_PER_SUBSCRIPTION = 16;
    uint256 internal constant MAX_SCHEDULE_RULES_PER_EXECUTOR = 8;
    uint256 internal constant ENGINE_SCHEDULE_RULES = 16;
    uint64 internal constant EVERY = 600;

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

    function test_D12_keepsReactGasUnder900kWhenEveryRefOnASubscriptionOrScheduleExpiresInOneReact() public {
        AlkawariExecutor second = _addSecondExecutor();
        for (uint256 i; i < MAX_RULES_PER_SUBSCRIPTION; ++i) {
            _createAndRegister(_fixedRule(ONE_USDC));
            _createAndRegisterOn(second, _fixedRule(ONE_USDC));
            address scheduleOwner = _scheduleOwner(i);
            _createAndRegisterAs(executor, scheduleOwner, _scheduleRule(EVERY, ONE_USDC));
            _createAndRegisterAs(second, scheduleOwner, _scheduleRule(EVERY, ONE_USDC));
        }
        vm.warp(block.timestamp + THIRTY_DAYS);
        uint256 fanOutGas = _measuredReact(_transferLog(BASE_SEPOLIA, triggerTokenOnBase, owner, 50 * ONE_USDC, 1));
        uint256 cronGas = _measuredReact(_cronLog());
        console2.log("react gas, 16 expired refs dropped + unsubscribe:", fanOutGas);
        console2.log("react gas, 16 expired schedules dropped + unsubscribe:", cronGas);
        assertEq(engine.scheduleCount(), 0);
        assertLt(fanOutGas, REACT_GAS_CEILING);
        assertLt(cronGas, REACT_GAS_CEILING);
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
