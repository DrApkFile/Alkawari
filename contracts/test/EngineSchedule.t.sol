// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { IReactive } from "@reactive/src/interfaces/IReactive.sol";
import { AlkawariFixture } from "./AlkawariFixture.sol";
import { REACTIVE_IGNORE_TOPIC } from "../src/AlkawariTypes.sol";

contract EngineScheduleTest is AlkawariFixture {
    uint64 internal constant EVERY = 600;

    bytes32 internal cronSubscriptionId;

    function setUp() public override {
        super.setUp();
        cronSubscriptionId = system.subscriptionId(
            address(engine), block.chainid, CRON_EMITTER, CRON100_TOPIC0, REACTIVE_IGNORE_TOPIC, REACTIVE_IGNORE_TOPIC,
            REACTIVE_IGNORE_TOPIC
        );
    }

    function test_A06_runsAScheduleRuleOnlyWhenBlockTimestampReachesNextRunAt() public {
        uint256 created = block.timestamp;
        uint256 ruleId = _createAndRegister(_scheduleRule(EVERY, ONE_USDC));
        assertEq(engine.scheduleAt(0).nextRunAt, created + EVERY);
        vm.roll(block.number + 10_000_000);
        vm.warp(created + EVERY - 1);
        assertEq(_reactCountingCallbacks(_cronLog()).length, 0);
        vm.warp(created + EVERY);
        CallbackRequest[] memory due = _reactCountingCallbacks(_cronLog());
        assertEq(due.length, 1);
        bytes memory expected = abi.encodeCall(
            executor.onTrigger, (address(0), ruleId, 0, keccak256(abi.encode("cron", ruleId, created + EVERY)))
        );
        assertEq(due[0].payload, expected);
        assertEq(engine.scheduleAt(0).nextRunAt, created + 2 * EVERY);
        vm.warp(created + 2 * EVERY - 1);
        assertEq(_reactCountingCallbacks(_cronLog()).length, 0);
    }

    function test_A06_doesNotCatchUpMissedRunsInABurst() public {
        uint256 created = block.timestamp;
        _createAndRegister(_scheduleRule(EVERY, ONE_USDC));
        vm.warp(created + 10 * EVERY + 7);
        assertEq(_reactCountingCallbacks(_cronLog()).length, 1);
        assertEq(_reactCountingCallbacks(_cronLog()).length, 0);
        assertEq(engine.scheduleAt(0).nextRunAt, created + 11 * EVERY + 7);
    }

    function test_subscribesToCronForTheFirstScheduleRuleAndUnsubscribesAfterTheLast() public {
        assertFalse(system.isSubscribed(cronSubscriptionId));
        uint256 first = _createAndRegister(_scheduleRule(EVERY, ONE_USDC));
        uint256 second = _createAndRegister(_scheduleRule(EVERY, ONE_USDC));
        assertTrue(system.isSubscribed(cronSubscriptionId));
        _cancelAndRelay(first);
        assertTrue(system.isSubscribed(cronSubscriptionId));
        assertEq(engine.scheduleAt(0).ruleId, second);
        _cancelAndRelay(second);
        assertFalse(system.isSubscribed(cronSubscriptionId));
        assertEq(engine.scheduleCount(), 0);
    }

    function test_ignoresCronTicksWithAnotherTopicOrFromAnotherChain() public {
        _createAndRegister(_scheduleRule(EVERY, ONE_USDC));
        vm.warp(block.timestamp + EVERY);
        IReactive.LogRecord memory wrongTopic = _cronLog();
        wrongTopic.topic0 = 0xe20b31294d84c3661ddc8f423abb9c70310d0cf172aa2714ead78029b325e3f4;
        assertEq(_reactCountingCallbacks(wrongTopic).length, 0);
        IReactive.LogRecord memory wrongChain = _cronLog();
        wrongChain.chainId = BASE_SEPOLIA;
        assertEq(_reactCountingCallbacks(wrongChain).length, 0);
    }
}
