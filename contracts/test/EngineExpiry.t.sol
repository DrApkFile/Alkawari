// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { Vm } from "forge-std/Vm.sol";
import { AlkawariFixture } from "./AlkawariFixture.sol";
import { REACTIVE_IGNORE_TOPIC, RuleInput } from "../src/AlkawariTypes.sol";

contract EngineExpiryTest is AlkawariFixture {
    event RuleUnregistered(uint256 indexed chainId, address indexed executor, uint256 indexed ruleId);
    event RuleNotRegistered(uint256 indexed chainId, address indexed executor, uint256 indexed ruleId, uint256 triggerKind);

    uint64 internal constant EVERY = 600;

    bytes32 internal triggerSubscription;
    bytes32 internal transferSubscriptionId;
    bytes32 internal cronSubscriptionId;

    function setUp() public override {
        super.setUp();
        uint256 ownerTopic = uint256(uint160(owner));
        triggerSubscription = engine.subscriptionKeyFor(BASE_SEPOLIA, triggerTokenOnBase, ownerTopic);
        transferSubscriptionId = system.subscriptionId(
            address(engine), BASE_SEPOLIA, triggerTokenOnBase, TRANSFER_TOPIC0, REACTIVE_IGNORE_TOPIC, ownerTopic,
            REACTIVE_IGNORE_TOPIC
        );
        cronSubscriptionId = system.subscriptionId(
            address(engine), block.chainid, CRON_EMITTER, CRON100_TOPIC0, REACTIVE_IGNORE_TOPIC, REACTIVE_IGNORE_TOPIC,
            REACTIVE_IGNORE_TOPIC
        );
    }

    function test_D12_dropsAnExpiredTokenReceivedRuleWithoutACallbackAndUnsubscribesWhenItWasTheLast() public {
        RuleInput memory input = _fixedRule(ONE_USDC);
        uint256 ruleId = _createAndRegister(input);
        vm.warp(input.expiresAt);
        vm.expectEmit(address(engine));
        emit RuleUnregistered(block.chainid, address(executor), ruleId);
        CallbackRequest[] memory requests =
            _reactCountingCallbacks(_transferLog(BASE_SEPOLIA, triggerTokenOnBase, owner, 5 * ONE_USDC, 1));
        assertEq(requests.length, 0);
        assertEq(engine.subscriptionSize(triggerSubscription), 0);
        assertFalse(system.isSubscribed(transferSubscriptionId));
    }

    function test_D12_dropsOnlyTheExpiredTokenReceivedRuleAndKeepsForwardingToTheLiveOne() public {
        RuleInput memory shortLived = _fixedRule(ONE_USDC);
        shortLived.expiresAt = uint64(block.timestamp + 1 days);
        _createAndRegister(shortLived);
        uint256 live = _createAndRegister(_fixedRule(2 * ONE_USDC));
        vm.warp(block.timestamp + 1 days);
        CallbackRequest[] memory requests =
            _reactCountingCallbacks(_transferLog(BASE_SEPOLIA, triggerTokenOnBase, owner, 5 * ONE_USDC, 1));
        assertEq(requests.length, 1);
        assertEq(requests[0].payload, abi.encodeCall(executor.onTrigger, (address(0), live, 5 * ONE_USDC, _key(1))));
        assertEq(engine.subscriptionSize(triggerSubscription), 1);
        assertTrue(system.isSubscribed(transferSubscriptionId));
    }

    function test_D12_dropsAnExpiredScheduleRuleWithoutACallbackAndUnsubscribesFromCronWhenItWasTheLast() public {
        RuleInput memory input = _scheduleRule(EVERY, ONE_USDC);
        uint256 ruleId = _createAndRegister(input);
        vm.warp(input.expiresAt);
        vm.expectEmit(address(engine));
        emit RuleUnregistered(block.chainid, address(executor), ruleId);
        assertEq(_reactCountingCallbacks(_cronLog()).length, 0);
        assertEq(engine.scheduleCount(), 0);
        assertFalse(system.isSubscribed(cronSubscriptionId));
    }

    function test_D12_dropsOnlyTheExpiredScheduleRuleAndRunsTheLiveOne() public {
        uint256 start = block.timestamp;
        _createAndRegister(_scheduleRule(EVERY, ONE_USDC));
        vm.warp(start + 3 days);
        uint256 live = _createAndRegister(_scheduleRule(EVERY, ONE_USDC));
        vm.warp(start + SEVEN_DAYS);
        CallbackRequest[] memory requests = _reactCountingCallbacks(_cronLog());
        assertEq(requests.length, 1);
        assertEq(engine.scheduleCount(), 1);
        assertEq(engine.scheduleAt(0).ruleId, live);
        assertTrue(system.isSubscribed(cronSubscriptionId));
    }

    function test_D12_doesNotRegisterARuleThatHasAlreadyExpiredWhenItsRuleCreatedArrives() public {
        RuleInput memory input = _fixedRule(ONE_USDC);
        vm.recordLogs();
        uint256 ruleId = _create(input);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        vm.warp(input.expiresAt);
        vm.expectEmit(address(engine));
        emit RuleNotRegistered(block.chainid, address(executor), ruleId, 1);
        _react(_toRecord(logs[0]));
        assertEq(engine.subscriptionSize(triggerSubscription), 0);
        assertFalse(system.isSubscribed(transferSubscriptionId));
    }

    function test_D12_ignoresALaterRuleCancelledForARuleTheEngineAlreadyDroppedOnExpiry() public {
        RuleInput memory input = _fixedRule(ONE_USDC);
        uint256 ruleId = _createAndRegister(input);
        vm.warp(input.expiresAt);
        _react(_transferLog(BASE_SEPOLIA, triggerTokenOnBase, owner, 5 * ONE_USDC, 1));
        vm.recordLogs();
        vm.prank(makeAddr("anyone"));
        executor.cancelRule(ruleId);
        _relayExecutorLogs(vm.getRecordedLogs());
        assertEq(engine.subscriptionSize(triggerSubscription), 0);
        assertEq(executor.activeOnSubscription(executor.getRule(ruleId).subscriptionKey), 0);
    }

    function test_D12_dropsAtMostFourExpiredTriggerRefsPerReactWithNoCallbacksAndTheRestOnTheNextTransfer() public {
        RuleInput memory shortLived = _fixedRule(ONE_USDC);
        shortLived.expiresAt = uint64(block.timestamp + 1 days);
        for (uint256 i; i < 6; ++i) {
            _createAndRegister(shortLived);
        }
        vm.warp(block.timestamp + 1 days);
        assertEq(_reactCountingCallbacks(_transferLog(BASE_SEPOLIA, triggerTokenOnBase, owner, 5 * ONE_USDC, 1)).length, 0);
        assertEq(engine.subscriptionSize(triggerSubscription), 2);
        assertTrue(system.isSubscribed(transferSubscriptionId));
        assertEq(_reactCountingCallbacks(_transferLog(BASE_SEPOLIA, triggerTokenOnBase, owner, 5 * ONE_USDC, 2)).length, 0);
        assertEq(engine.subscriptionSize(triggerSubscription), 0);
        assertFalse(system.isSubscribed(transferSubscriptionId));
    }

    function test_D12_dropsAtMostFourExpiredScheduleRefsPerTickWithNoCallbacksAndTheRestOnTheNextTick() public {
        for (uint256 i; i < 6; ++i) {
            _createAndRegisterAs(executor, _scheduleOwner(i / 2), _scheduleRule(EVERY, ONE_USDC));
        }
        vm.warp(block.timestamp + SEVEN_DAYS);
        assertEq(_reactCountingCallbacks(_cronLog()).length, 0);
        assertEq(engine.scheduleCount(), 2);
        assertTrue(system.isSubscribed(cronSubscriptionId));
        assertEq(_reactCountingCallbacks(_cronLog()).length, 0);
        assertEq(engine.scheduleCount(), 0);
        assertFalse(system.isSubscribed(cronSubscriptionId));
    }

    function _key(uint256 txHash_) private pure returns (bytes32) {
        return keccak256(abi.encode(BASE_SEPOLIA, txHash_, uint256(1)));
    }
}
