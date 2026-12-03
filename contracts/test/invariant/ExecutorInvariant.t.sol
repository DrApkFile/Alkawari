// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { console } from "forge-std/console.sol";
import { AlkawariFixture } from "../AlkawariFixture.sol";
import { RefusalReason, RuleView } from "../../src/AlkawariTypes.sol";
import { ExecutorHandler, HandlerSetup } from "./ExecutorHandler.sol";

contract ExecutorInvariantTest is AlkawariFixture {
    uint256 internal constant OWNERS = 3;
    uint8 internal constant LAST_REASON = RefusalReason.AMOUNT_ZERO;

    ExecutorHandler internal handler;
    uint256 internal minted;

    function setUp() public override {
        super.setUp();
        address[] memory ruleOwners = new address[](OWNERS);
        for (uint256 i; i < OWNERS; ++i) {
            ruleOwners[i] = makeAddr(string.concat("invariantOwner", vm.toString(i)));
            usdc.mint(ruleOwners[i], OWNER_FUNDS);
            vm.prank(ruleOwners[i]);
            usdc.approve(address(executor), type(uint256).max);
        }
        minted = OWNER_FUNDS * OWNERS;
        handler = new ExecutorHandler(
            HandlerSetup(executor, proxy, usdc, address(engine), triggerTokenOnBase, BASE_SEPOLIA, ruleOwners)
        );
        bytes4[] memory selectors = new bytes4[](8);
        selectors[0] = ExecutorHandler.createRule.selector;
        selectors[1] = ExecutorHandler.fire.selector;
        selectors[2] = ExecutorHandler.fireReplay.selector;
        selectors[3] = ExecutorHandler.togglePause.selector;
        selectors[4] = ExecutorHandler.cancel.selector;
        selectors[5] = ExecutorHandler.warp.selector;
        selectors[6] = ExecutorHandler.stressFunds.selector;
        selectors[7] = ExecutorHandler.fireNewest.selector;
        targetSelector(FuzzSelector({ addr: address(handler), selectors: selectors }));
        targetContract(address(handler));
    }

    function invariant_pulledPerRulePerUtcDayNeverExceedsPerDay() public view {
        uint256 count = handler.ruleCountSeen();
        for (uint256 i; i < count; ++i) {
            uint256 ruleId = handler.ruleIds(i);
            RuleView memory rule = executor.getRule(ruleId);
            uint256[] memory dayList = handler.daysPaidFor(ruleId);
            for (uint256 d; d < dayList.length; ++d) {
                assertLe(handler.pulledOnDay(ruleId, dayList[d]), rule.perDay, "pulled in one UTC day above perDay");
            }
            assertLe(rule.spentInDay, rule.perDay, "stored spentInDay above perDay");
        }
    }

    function invariant_pulledPerRunNeverExceedsPerRun() public view {
        (, , uint256 overPerRun, , , ) = handler.violations();
        assertEq(overPerRun, 0, "a run pulled more than perRun");
    }

    function invariant_nothingIsPulledForACancelledPausedOrExpiredRule() public view {
        (uint256 pulledWhileInactive, , , , , ) = handler.violations();
        assertEq(pulledWhileInactive, 0, "pulled for a cancelled, paused or expired rule");
    }

    function invariant_theSameTriggerKeyNeverPaysTwice() public view {
        (, uint256 paidTwice, , , , ) = handler.violations();
        assertEq(paidTwice, 0, "a trigger key paid twice");
    }

    function invariant_refusalsNeverMoveTokens() public view {
        (, , , uint256 refusalMoved, uint256 unaccountedMove, ) = handler.violations();
        assertEq(refusalMoved, 0, "a refusal moved tokens");
        assertEq(unaccountedMove, 0, "tokens moved without a matching RuleExecuted");
    }

    function invariant_authenticatedCallbacksNeverRevert() public view {
        (, , , , , uint256 callbackReverted) = handler.violations();
        assertEq(callbackReverted, 0, "onTrigger reverted for an authenticated callback");
    }

    function invariant_tokensAreConserved() public view {
        uint256 held = usdc.balanceOf(handler.sink()) + usdc.balanceOf(owner);
        for (uint256 i; i < handler.ownerCount(); ++i) {
            held += usdc.balanceOf(handler.ownerAt(i));
        }
        uint256 count = handler.ruleCountSeen();
        for (uint256 i; i < count; ++i) {
            held += usdc.balanceOf(executor.getRule(handler.ruleIds(i)).recipient);
        }
        assertEq(held, minted + OWNER_FUNDS, "tokens appeared or vanished");
    }

    function afterInvariant() external view {
        uint256[12] memory counts = handler.callCounts();
        console.log("handler calls: created", counts[0], "create reverted", counts[1]);
        console.log("fired", counts[2], "executed", counts[3]);
        console.log("notified", counts[4], "paused", counts[5]);
        console.log("resumed", counts[6], "cancelled", counts[7]);
        console.log("UTC days crossed", counts[8], "pulled total (base units)", handler.totalPulled());
        console.log("replays fired", counts[11], "allowance changes", counts[9]);
        for (uint8 reason = RefusalReason.RULE_NOT_FOUND; reason <= LAST_REASON; ++reason) {
            console.log("refused reason", reason, handler.refusedFor(reason));
        }
    }
}
