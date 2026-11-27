// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { AbstractPayer } from "@reactive/src/base/AbstractPayer.sol";
import { IReactive } from "@reactive/src/interfaces/IReactive.sol";
import { AlkawariFixture } from "./AlkawariFixture.sol";
import { AlkawariExecutor } from "../src/AlkawariExecutor.sol";
import { EngineRegistry } from "../src/EngineRegistry.sol";
import { IAlkawariExecutorEvents } from "../src/IAlkawari.sol";
import { REACTIVE_IGNORE_TOPIC } from "../src/AlkawariTypes.sol";

contract EngineReactTest is AlkawariFixture {
    event RuleNotRegistered(uint256 indexed chainId, address indexed executor, uint256 indexed ruleId, uint256 triggerKind);

    bytes32 internal triggerSubscription;
    bytes32 internal transferSubscriptionId;

    function setUp() public override {
        super.setUp();
        uint256 ownerTopic = uint256(uint160(owner));
        triggerSubscription = engine.subscriptionKeyFor(BASE_SEPOLIA, triggerTokenOnBase, ownerTopic);
        transferSubscriptionId = system.subscriptionId(
            address(engine), BASE_SEPOLIA, triggerTokenOnBase, TRANSFER_TOPIC0, REACTIVE_IGNORE_TOPIC, ownerTopic,
            REACTIVE_IGNORE_TOPIC
        );
    }

    function test_rejectsReactFromAnyCallerButTheSystemContract() public {
        address caller = makeAddr("notSystem");
        IReactive.LogRecord memory log = _transferLog(BASE_SEPOLIA, triggerTokenOnBase, owner, ONE_USDC, 1);
        vm.prank(caller);
        vm.expectRevert(abi.encodeWithSelector(AbstractPayer.NotAuthorized.selector, caller, SYSTEM_ADDRESS));
        engine.react(log);
    }

    function test_subscribesToExecutorLifecycleEventsWhenAnExecutorIsAdded() public view {
        bytes32 created = system.subscriptionId(
            address(engine), block.chainid, address(executor), uint256(IAlkawariExecutorEvents.RuleCreated.selector),
            REACTIVE_IGNORE_TOPIC, REACTIVE_IGNORE_TOPIC, REACTIVE_IGNORE_TOPIC
        );
        bytes32 cancelled = system.subscriptionId(
            address(engine), block.chainid, address(executor), uint256(IAlkawariExecutorEvents.RuleCancelled.selector),
            REACTIVE_IGNORE_TOPIC, REACTIVE_IGNORE_TOPIC, REACTIVE_IGNORE_TOPIC
        );
        assertTrue(system.isSubscribed(created));
        assertTrue(system.isSubscribed(cancelled));
    }

    function test_onlyTheOwnerCanAddAnExecutor() public {
        vm.prank(makeAddr("stranger"));
        vm.expectRevert(EngineRegistry.NotOwner.selector);
        engine.addExecutor(1301, makeAddr("executor2"));
    }

    function test_subscribesToTheTriggerWhenARuleIsCreatedAndUnsubscribesWhenTheLastRuleOnItIsCancelled() public {
        uint256 first = _createAndRegister(_percentRule(1000));
        assertTrue(system.isSubscribed(transferSubscriptionId));
        uint256 second = _createAndRegister(_fixedRule(ONE_USDC));
        assertEq(engine.subscriptionSize(triggerSubscription), 2);
        _cancelAndRelay(first);
        assertTrue(system.isSubscribed(transferSubscriptionId));
        assertEq(engine.subscriptionSize(triggerSubscription), 1);
        _cancelAndRelay(second);
        assertFalse(system.isSubscribed(transferSubscriptionId));
        assertEq(engine.subscriptionSize(triggerSubscription), 0);
    }

    function test_forwardsToTheRemainingRuleAfterAnotherRuleOnTheSameSubscriptionIsCancelled() public {
        uint256 first = _createAndRegister(_fixedRule(ONE_USDC));
        uint256 second = _createAndRegister(_fixedRule(2 * ONE_USDC));
        _cancelAndRelay(first);
        CallbackRequest[] memory requests =
            _reactCountingCallbacks(_transferLog(BASE_SEPOLIA, triggerTokenOnBase, owner, 5 * ONE_USDC, 9));
        assertEq(requests.length, 1);
        (, uint256 ruleId,,) = _decodePayload(requests[0].payload);
        assertEq(ruleId, second);
    }

    function test_ignoresALogWithTheWrongTopicCountWithoutReverting() public {
        _createAndRegister(_percentRule(1000));
        IReactive.LogRecord memory log = _transferLog(BASE_SEPOLIA, triggerTokenOnBase, owner, 50 * ONE_USDC, 1);
        log.opCode = 2;
        assertEq(_reactCountingCallbacks(log).length, 0);
        log.opCode = 4;
        assertEq(_reactCountingCallbacks(log).length, 0);
        log.opCode = 3;
        log.data = abi.encode(uint256(1), uint256(2));
        assertEq(_reactCountingCallbacks(log).length, 0);
    }

    function test_requestsNoCallbackForATransferBelowTheRulesMinimum() public {
        _createAndRegister(_percentRule(1000));
        uint256 belowMinimum = ONE_USDC - 1;
        assertEq(_reactCountingCallbacks(_transferLog(BASE_SEPOLIA, triggerTokenOnBase, owner, belowMinimum, 1)).length, 0);
        assertEq(_reactCountingCallbacks(_transferLog(BASE_SEPOLIA, triggerTokenOnBase, owner, ONE_USDC, 2)).length, 1);
    }

    function test_requestsACallbackToTheExecutorWithThePrdTriggerKeyAndGasLimit() public {
        uint256 ruleId = _createAndRegister(_percentRule(1000));
        IReactive.LogRecord memory log = _transferLog(BASE_SEPOLIA, triggerTokenOnBase, owner, 40 * ONE_USDC, 777);
        log.logIndex = 5;
        CallbackRequest[] memory requests = _reactCountingCallbacks(log);
        assertEq(requests.length, 1);
        assertEq(requests[0].chainId, block.chainid);
        assertEq(requests[0].recipient, address(executor));
        assertEq(requests[0].gasLimit, 1_000_000);
        (address reactive, uint256 id, uint256 observed, bytes32 key) = _decodePayload(requests[0].payload);
        assertEq(reactive, address(0));
        assertEq(id, ruleId);
        assertEq(observed, 40 * ONE_USDC);
        assertEq(key, keccak256(abi.encode(BASE_SEPOLIA, uint256(777), uint256(5))));
    }

    function test_ignoresTransfersToOtherAddressesAndRuleEventsFromUntrustedContracts() public {
        _createAndRegister(_percentRule(1000));
        address other = makeAddr("other");
        assertEq(_reactCountingCallbacks(_transferLog(BASE_SEPOLIA, triggerTokenOnBase, other, 9 * ONE_USDC, 1)).length, 0);
        AlkawariExecutor rogue = _deployExecutor();
        vm.recordLogs();
        vm.prank(owner);
        rogue.createRule(_scheduleRule(600, ONE_USDC));
        _react(_toRecord(vm.getRecordedLogs()[0]));
        assertEq(engine.scheduleCount(), 0);
    }

    function test_registersADuplicatedRuleCreatedLogOnlyOnce() public {
        vm.recordLogs();
        _create(_fixedRule(ONE_USDC));
        IReactive.LogRecord memory log = _toRecord(vm.getRecordedLogs()[0]);
        _react(log);
        _react(log);
        assertEq(engine.subscriptionSize(triggerSubscription), 1);
    }

    function test_refusesAThirdExecutorBeyondMaxExecutors() public {
        _addSecondExecutor();
        vm.expectRevert(EngineRegistry.ExecutorLimitReached.selector);
        engine.addExecutor(1301, makeAddr("thirdExecutor"));
    }

    function test_stillRefusesASeventeenthRuleOnOneSubscriptionFromAFaultyTrustedExecutor() public {
        AlkawariExecutor second = _addSecondExecutor();
        for (uint256 i; i < 8; ++i) {
            _createAndRegister(_fixedRule(ONE_USDC));
            _createAndRegisterOn(second, _fixedRule(ONE_USDC));
        }
        assertEq(engine.subscriptionSize(triggerSubscription), 16);
        vm.recordLogs();
        _createOn(second, _scheduleRule(600, ONE_USDC));
        IReactive.LogRecord memory forged = _toRecord(vm.getRecordedLogs()[0]);
        forged.topic1 = 99;
        forged.data = abi.encode(
            uint256(1), BASE_SEPOLIA, uint256(uint160(triggerTokenOnBase)), REACTIVE_IGNORE_TOPIC,
            uint256(uint160(owner)), ONE_USDC, uint256(0), uint256(0), block.timestamp + THIRTY_DAYS
        );
        vm.expectEmit(address(engine));
        emit RuleNotRegistered(block.chainid, address(second), 99, 1);
        _react(forged);
        assertEq(engine.subscriptionSize(triggerSubscription), 16);
    }

    function _decodePayload(bytes memory payload_) internal pure returns (address, uint256, uint256, bytes32) {
        bytes memory args = new bytes(payload_.length - 4);
        for (uint256 i; i < args.length; ++i) {
            args[i] = payload_[i + 4];
        }
        return abi.decode(args, (address, uint256, uint256, bytes32));
    }
}
