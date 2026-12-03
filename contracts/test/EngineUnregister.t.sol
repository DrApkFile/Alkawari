// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { Vm } from "forge-std/Test.sol";
import { AlkawariFixture } from "./AlkawariFixture.sol";
import { EngineHarness } from "./harness/EngineHarness.sol";

contract EngineUnregisterTest is AlkawariFixture {
    uint8 internal constant WATCH_KIND = 4;
    uint64 internal constant EVERY = 600;
    uint256 internal constant WATCH_RULE_ID = 99;
    bytes32 internal constant WATCH_KEY = keccak256("planted watch subscription");

    EngineHarness internal harness;

    function setUp() public override {
        super.setUp();
        harness = new EngineHarness();
        harness.addExecutor(block.chainid, address(executor));
    }

    function test_W01_unregisteringAWatchRefLeavesTheScheduleListIntact() public {
        uint256 scheduleId = _registerScheduleOnHarness();
        harness.plantTriggerRef(WATCH_KIND, block.chainid, address(executor), WATCH_RULE_ID, WATCH_KEY);
        assertEq(harness.scheduleCount(), 1);
        harness.unregister(block.chainid, address(executor), WATCH_RULE_ID);
        assertEq(harness.subscriptionSize(WATCH_KEY), 0, "watch ref not removed from its subscription");
        assertEq(harness.scheduleCount(), 1, "a schedule was removed by a watch unregister");
        assertEq(harness.scheduleAt(0).ruleId, scheduleId);
        assertEq(harness.locationOf(block.chainid, address(executor), scheduleId).indexPlusOne, 1);
    }

    function _registerScheduleOnHarness() private returns (uint256 ruleId_) {
        vm.recordLogs();
        ruleId_ = _create(_scheduleRule(EVERY, ONE_USDC));
        Vm.Log[] memory logs = vm.getRecordedLogs();
        vm.startPrank(SYSTEM_ADDRESS);
        for (uint256 i; i < logs.length; ++i) {
            if (logs[i].emitter == address(executor)) harness.react(_toRecord(logs[i]));
        }
        vm.stopPrank();
    }
}
