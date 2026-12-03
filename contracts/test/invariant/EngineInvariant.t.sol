// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { console } from "forge-std/console.sol";
import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { AlkawariFixture } from "../AlkawariFixture.sol";
import { AlkawariExecutor } from "../../src/AlkawariExecutor.sol";
import { EngineRegistry } from "../../src/EngineRegistry.sol";
import { Environment } from "../../src/AlkawariLimits.sol";
import { RuleView, TriggerKind, TriggerTokenConfig } from "../../src/AlkawariTypes.sol";
import { EngineHarness } from "../harness/EngineHarness.sol";
import { EngineHandler } from "./EngineHandler.sol";
import { DemoNFT } from "../../src/demo/DemoNFT.sol";

contract EngineInvariantTest is AlkawariFixture {
    uint256 internal constant OWNERS = 3;

    EngineHarness internal harness;
    AlkawariExecutor internal watched;
    EngineHandler internal handler;

    function setUp() public override {
        super.setUp();
        harness = new EngineHarness();
        TriggerTokenConfig[] memory triggerTokens = new TriggerTokenConfig[](1);
        triggerTokens[0] = TriggerTokenConfig(block.chainid, address(usdc), address(usdc), USDC_DECIMALS);
        address[] memory actionTokens = new address[](1);
        actionTokens[0] = address(usdc);
        watched = new AlkawariExecutor(
            IPayable(payable(address(proxy))), address(harness), Environment.Testnet, actionTokens, triggerTokens
        );
        harness.addExecutor(block.chainid, address(watched));
        address[] memory ruleOwners = new address[](OWNERS);
        for (uint256 i; i < OWNERS; ++i) {
            ruleOwners[i] = makeAddr(string.concat("engineOwner", vm.toString(i)));
        }
        handler = new EngineHandler(harness, watched, address(usdc), address(new DemoNFT()), ruleOwners);
        bytes4[] memory selectors = new bytes4[](7);
        selectors[0] = EngineHandler.create.selector;
        selectors[1] = EngineHandler.cancel.selector;
        selectors[2] = EngineHandler.warp.selector;
        selectors[3] = EngineHandler.cron.selector;
        selectors[4] = EngineHandler.approval.selector;
        selectors[5] = EngineHandler.transfer.selector;
        selectors[6] = EngineHandler.nftSent.selector;
        targetSelector(FuzzSelector({ addr: address(handler), selectors: selectors }));
        targetContract(address(handler));
    }

    function invariant_watchRulesNeverEnterTheScheduleList() public view {
        uint256 count = harness.scheduleCount();
        for (uint256 i; i < count; ++i) {
            assertEq(handler.kindOf(harness.scheduleAt(i).ruleId), TriggerKind.SCHEDULE, "a non-schedule rule is scheduled");
        }
    }

    function invariant_everyLocationPointsAtARefOfItsOwnKind() public view {
        uint256 count = handler.ruleCountSeen();
        for (uint256 i; i < count; ++i) {
            uint256 ruleId = handler.ruleIds(i);
            EngineRegistry.Location memory location = harness.locationOf(block.chainid, address(watched), ruleId);
            if (location.indexPlusOne == 0) continue;
            uint8 kind = handler.kindOf(ruleId);
            assertEq(location.kind, kind, "location kind differs from the rule's kind");
            uint256 found = kind == TriggerKind.SCHEDULE
                ? harness.scheduleAt(location.indexPlusOne - 1).ruleId
                : harness.refAt(location.subscriptionKey, location.indexPlusOne - 1).ruleId;
            assertEq(found, ruleId, "location points at another rule");
            RuleView memory rule = watched.getRule(ruleId);
            assertFalse(rule.cancelled, "a cancelled rule is still registered");
        }
    }

    function invariant_aLogIsForwardedOnlyAlongThePathItsShapeSelects() public view {
        assertEq(handler.wrongPath(), 0, "a log reached a rule of another kind or the wrong callback");
    }

    function afterInvariant() external view {
        console.log("rules created", handler.ruleCountSeen(), "cancelled", handler.cancels());
        console.log("forwarded onTrigger", handler.forwardedTriggers(), "onWatch", handler.forwardedWatches());
        console.log("schedules registered now", harness.scheduleCount());
    }
}
