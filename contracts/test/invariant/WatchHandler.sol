// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { CommonBase } from "forge-std/Base.sol";
import { StdUtils } from "forge-std/StdUtils.sol";
import { AlkawariExecutor } from "../../src/AlkawariExecutor.sol";
import { ActionKind, RuleInput, TriggerKind } from "../../src/AlkawariTypes.sol";
import { MockCallbackProxy } from "../mocks/MockCallbackProxy.sol";
import { MockUSDC } from "../mocks/MockUSDC.sol";
import { ExecutorHandler } from "./ExecutorHandler.sol";

contract WatchHandler is CommonBase, StdUtils {
    uint256 internal constant ONE_USDC = 1e6;
    uint256 internal constant MAX_THRESHOLD_USDC = 1000;
    uint256 internal constant MAX_EXPIRY = 30 days;
    uint256 internal constant KEY_POOL = 6;
    uint256 internal constant MONEY_ODDS = 4;
    uint256 internal constant CANCEL_ODDS = 3;
    uint64 internal constant CALLBACK_GAS = 1_000_000;

    AlkawariExecutor internal immutable executor;
    MockCallbackProxy internal immutable proxy;
    MockUSDC internal immutable usdc;
    address internal immutable engine;
    ExecutorHandler internal immutable moneyHandler;
    address internal immutable nft;

    uint256[] public watchIds;
    uint256 public watchMoved;
    uint256 public callbackReverted;
    uint256 public moneyActionAccepted;
    uint256 public created;
    uint256 public watchedEvents;

    constructor(ExecutorHandler moneyHandler_, MockCallbackProxy proxy_, address engine_, address nft_) {
        nft = nft_;
        moneyHandler = moneyHandler_;
        executor = moneyHandler_.executor();
        usdc = moneyHandler_.usdc();
        proxy = proxy_;
        engine = engine_;
    }

    function watchCount() external view returns (uint256) {
        return watchIds.length;
    }

    function createWatch(uint256 ownerSeed_, uint256 minSeed_, uint256 timeSeed_, uint256 actionSeed_) external {
        address watchOwner = moneyHandler.ownerAt(ownerSeed_ % moneyHandler.ownerCount());
        RuleInput memory input;
        input.triggerKind = TriggerKind.APPROVAL_GIVEN;
        input.triggerChainId = block.chainid;
        input.triggerToken = address(usdc);
        input.minAmount = bound(minSeed_, 0, MAX_THRESHOLD_USDC * ONE_USDC);
        input.actionKind = ActionKind.NOTIFY;
        input.expiresAt = uint64(block.timestamp + bound(timeSeed_, 1 hours, MAX_EXPIRY));
        input.maxRuns = uint32(timeSeed_ >> 64) % 4;
        if (actionSeed_ >> 16 & 1 == 1) {
            input.triggerKind = TriggerKind.NFT_SENT;
            input.triggerToken = nft;
            input.minAmount = 0;
        }
        bool money = actionSeed_ % MONEY_ODDS == 0;
        if (money) _makeMoney(input, actionSeed_);
        vm.prank(watchOwner);
        try executor.createRule(input) returns (uint256 ruleId) {
            if (money) moneyActionAccepted += 1;
            watchIds.push(ruleId);
            created += 1;
        } catch { }
    }

    function fireWatch(uint256 ruleSeed_, uint256 valueSeed_, uint256 keySeed_, bool viaTrigger_) external {
        if (watchIds.length == 0) return;
        _fireAndCompare(watchIds[ruleSeed_ % watchIds.length], valueSeed_, keySeed_, viaTrigger_);
    }

    function fireWatchAtMoneyRule(uint256 ruleSeed_, uint256 valueSeed_, uint256 keySeed_) external {
        uint256 count = moneyHandler.ruleCountSeen();
        if (count == 0) return;
        _fireAndCompare(moneyHandler.ruleIds(ruleSeed_ % count), valueSeed_, keySeed_, false);
    }

    function cancelWatch(uint256 ruleSeed_) external {
        if (watchIds.length == 0 || ruleSeed_ % CANCEL_ODDS != 0) return;
        uint256 ruleId = watchIds[ruleSeed_ % watchIds.length];
        vm.prank(executor.getRule(ruleId).owner);
        try executor.cancelRule(ruleId) { } catch { }
    }

    function _fireAndCompare(uint256 ruleId_, uint256 valueSeed_, uint256 keySeed_, bool viaTrigger_) private {
        uint256 heldBefore = _held();
        uint256 runsBefore = executor.getRule(ruleId_).runs;
        bytes32 key = bytes32(keySeed_ % KEY_POOL + 1);
        uint256 value = bound(valueSeed_, 0, MAX_THRESHOLD_USDC * ONE_USDC);
        bytes memory payload = viaTrigger_
            ? abi.encodeCall(AlkawariExecutor.onTrigger, (address(0), ruleId_, value, key))
            : abi.encodeCall(AlkawariExecutor.onWatch, (address(0), ruleId_, key, address(this), value, key));
        if (!proxy.deliver(address(executor), engine, CALLBACK_GAS, payload)) callbackReverted += 1;
        if (_held() != heldBefore) watchMoved += 1;
        if (executor.getRule(ruleId_).runs != runsBefore) watchedEvents += 1;
    }

    function _held() private view returns (uint256 held_) {
        held_ = usdc.balanceOf(moneyHandler.sink()) + usdc.balanceOf(address(executor));
        for (uint256 i; i < moneyHandler.ownerCount(); ++i) {
            held_ += usdc.balanceOf(moneyHandler.ownerAt(i));
        }
    }

    function _makeMoney(RuleInput memory input_, uint256 actionSeed_) private view {
        input_.actionKind = actionSeed_ >> 8 & 1 == 0 ? ActionKind.SEND_FIXED : ActionKind.SEND_PERCENT;
        input_.actionToken = address(usdc);
        input_.recipient = moneyHandler.sink();
        input_.perRun = ONE_USDC;
        input_.perDay = ONE_USDC;
        if (input_.actionKind == ActionKind.SEND_FIXED) input_.amount = ONE_USDC;
        else input_.percentBps = 100;
    }
}
