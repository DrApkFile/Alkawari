// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { IReactive } from "@reactive/src/interfaces/IReactive.sol";
import { AlkawariFixture } from "./AlkawariFixture.sol";
import { REACTIVE_IGNORE_TOPIC, TriggerKind } from "../src/AlkawariTypes.sol";

contract EngineWatchRegistrationTest is AlkawariFixture {
    event RuleNotRegistered(uint256 indexed chainId, address indexed executor, uint256 indexed ruleId, uint256 triggerKind);
    event RuleRegistered(uint256 indexed chainId, address indexed executor, uint256 indexed ruleId, uint256 triggerKind);

    uint256 internal constant FORGED_RULE = 99;

    function test_W26_registersAWellFormedApprovalWatchLog() public {
        _expectRegistered(_forgedWatch(block.chainid, uint160(owner), REACTIVE_IGNORE_TOPIC), true);
    }

    function test_W26_refusesAWatchLogWhoseOwnerIsInTopic2() public {
        _expectRegistered(_forgedWatch(block.chainid, REACTIVE_IGNORE_TOPIC, uint160(owner)), false);
    }

    function test_W30_refusesAWatchLogWithTheOwnerInTopic1AndAnythingButTheWildcardInTopic2() public {
        _expectRegistered(_forgedWatch(block.chainid, uint160(owner), uint160(owner)), false);
        _expectRegistered(_forgedWatch(block.chainid, uint160(owner), 0), false);
    }

    function test_W26_refusesAWatchLogWithAZeroOrOversizedOwnerTopic() public {
        _expectRegistered(_forgedWatch(block.chainid, 0, REACTIVE_IGNORE_TOPIC), false);
        _expectRegistered(_forgedWatch(block.chainid, uint256(type(uint160).max) + 1, REACTIVE_IGNORE_TOPIC), false);
    }

    function test_W26_refusesAWatchLogForAnotherChainThanTheExecutors() public {
        _expectRegistered(_forgedWatch(BASE_SEPOLIA, uint160(owner), REACTIVE_IGNORE_TOPIC), false);
    }

    function test_W26_refusesATokenReceivedLogWhoseTopic1IsNotTheWildcard() public {
        IReactive.LogRecord memory forged = _forgedWatch(BASE_SEPOLIA, uint160(owner), uint160(owner));
        forged.data = abi.encode(
            uint256(TriggerKind.TOKEN_RECEIVED), BASE_SEPOLIA, uint256(uint160(triggerTokenOnBase)), uint256(uint160(owner)),
            uint256(uint160(owner)), ONE_USDC, uint256(0), uint256(0), block.timestamp + THIRTY_DAYS
        );
        vm.expectEmit(address(engine));
        emit RuleNotRegistered(block.chainid, address(executor), FORGED_RULE, TriggerKind.TOKEN_RECEIVED);
        _react(forged);
    }

    function test_W27_neverPutsAWatchRuleInTheScheduleList() public {
        _createAndRegister(_approvalWatch(0));
        _createAndRegister(_scheduleRule(TESTNET_MIN_SCHEDULE, ONE_USDC));
        assertEq(engine.scheduleCount(), 1);
        assertEq(engine.scheduleAt(0).ruleId, 2);
    }

    function _expectRegistered(IReactive.LogRecord memory forged_, bool registered_) private {
        vm.expectEmit(address(engine));
        if (registered_) emit RuleRegistered(block.chainid, address(executor), FORGED_RULE, TriggerKind.APPROVAL_GIVEN);
        else emit RuleNotRegistered(block.chainid, address(executor), FORGED_RULE, TriggerKind.APPROVAL_GIVEN);
        _react(forged_);
    }

    function _forgedWatch(uint256 chainId_, uint256 topic1_, uint256 topic2_)
        private
        returns (IReactive.LogRecord memory forged_)
    {
        vm.recordLogs();
        _create(_notifyRule());
        forged_ = _toRecord(vm.getRecordedLogs()[0]);
        forged_.topic1 = FORGED_RULE;
        forged_.data = abi.encode(
            uint256(TriggerKind.APPROVAL_GIVEN), chainId_, uint256(uint160(address(usdc))), topic1_, topic2_, uint256(0),
            uint256(0), uint256(0), block.timestamp + THIRTY_DAYS
        );
    }
}
