// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { CommonBase } from "forge-std/Base.sol";
import { StdUtils } from "forge-std/StdUtils.sol";
import { Vm } from "forge-std/Vm.sol";
import { AlkawariExecutor } from "../../src/AlkawariExecutor.sol";
import { ActionKind, RuleView, RuleInput, TriggerKind } from "../../src/AlkawariTypes.sol";
import { MockCallbackProxy } from "../mocks/MockCallbackProxy.sol";
import { MockUSDC } from "../mocks/MockUSDC.sol";
import { FireSnapshot, HandlerGhosts } from "./HandlerGhosts.sol";

struct HandlerSetup {
    AlkawariExecutor executor;
    MockCallbackProxy proxy;
    MockUSDC usdc;
    address engine;
    address triggerTokenOnBase;
    uint256 baseChainId;
    address[] owners;
}

contract ExecutorHandler is CommonBase, StdUtils, HandlerGhosts {
    uint256 internal constant ONE_USDC = 1e6;
    uint256 internal constant MAX_FIXED_USDC = 150;
    uint256 internal constant MAX_PER_DAY_USDC = 1000;
    uint256 internal constant MAX_OBSERVED_USDC = 5000;
    uint256 internal constant KEY_POOL = 6;
    uint256 internal constant MAX_RUNS = 6;
    uint256 internal constant MIN_SCHEDULE_SECONDS = 120;
    uint256 internal constant MAX_SCHEDULE_SECONDS = 2 days;
    uint256 internal constant MAX_TOKEN_EXPIRY = 30 days;
    uint256 internal constant MAX_SCHEDULE_EXPIRY = 7 days;
    uint256 internal constant MAX_WARP = 36 hours;
    uint256 internal constant MIDNIGHT_SLACK = 10;
    uint256 internal constant SINK_SHARE_DIVISOR = 2;
    uint16 internal constant MAX_BPS = 10_000;
    uint64 internal constant CALLBACK_GAS = 1_000_000;
    uint256 internal constant PAUSE_ODDS = 2;
    uint256 internal constant CANCEL_ODDS = 4;

    bytes32 internal constant REFUSED_TOPIC = keccak256("RuleRefused(uint256,bytes32,uint8)");
    bytes32 internal constant EXECUTED_TOPIC = keccak256("RuleExecuted(uint256,bytes32,uint256)");

    AlkawariExecutor public immutable executor;
    MockCallbackProxy internal immutable proxy;
    MockUSDC public immutable usdc;
    address internal immutable engine;
    address internal immutable triggerTokenOnBase;
    uint256 internal immutable baseChainId;
    address public immutable sink = address(uint160(uint256(keccak256("alkawari.invariant.sink"))));
    address[] internal owners;

    constructor(HandlerSetup memory setup_) {
        executor = setup_.executor;
        proxy = setup_.proxy;
        usdc = setup_.usdc;
        engine = setup_.engine;
        triggerTokenOnBase = setup_.triggerTokenOnBase;
        baseChainId = setup_.baseChainId;
        owners = setup_.owners;
    }

    function ownerCount() external view returns (uint256) {
        return owners.length;
    }

    function ownerAt(uint256 index_) external view returns (address) {
        return owners[index_];
    }

    function createRule(uint256 ownerSeed_, uint256 kindSeed_, uint256 sizeSeed_, uint256 capSeed_, uint256 timeSeed_)
        external
    {
        address ruleOwner = owners[ownerSeed_ % owners.length];
        RuleInput memory input = _input(kindSeed_, sizeSeed_, capSeed_, timeSeed_);
        input.recipient = _recipientFor(executor.ruleCount() + 1);
        vm.prank(ruleOwner);
        try executor.createRule(input) returns (uint256 ruleId) {
            ruleIds.push(ruleId);
            calls.created += 1;
        } catch {
            calls.createReverted += 1;
        }
    }

    function fire(uint256 ruleSeed_, uint256 observedSeed_, uint256 keySeed_) external {
        if (ruleIds.length == 0) return;
        _fire(ruleIds[ruleSeed_ % ruleIds.length], observedSeed_, bytes32(keySeed_ % KEY_POOL + 1));
    }

    function fireReplay(uint256 ruleSeed_, uint256 observedSeed_) external {
        if (ruleIds.length == 0) return;
        uint256 ruleId = ruleIds[ruleSeed_ % ruleIds.length];
        for (uint256 k = 1; k <= KEY_POOL; ++k) {
            if (executor.usedTriggerKey(ruleId, bytes32(k))) {
                _fire(ruleId, observedSeed_, bytes32(k));
                calls.replays += 1;
                return;
            }
        }
    }

    function fireNewest(uint256 observedSeed_, uint256 keySeed_) external {
        if (ruleIds.length == 0) return;
        _fire(ruleIds[ruleIds.length - 1], observedSeed_, bytes32(keySeed_ % KEY_POOL + 1));
    }

    function togglePause(uint256 ruleSeed_) external {
        if (ruleIds.length == 0 || ruleSeed_ % PAUSE_ODDS != 0) return;
        uint256 ruleId = ruleIds[ruleSeed_ % ruleIds.length];
        RuleView memory rule = executor.getRule(ruleId);
        vm.prank(rule.owner);
        if (rule.paused) {
            try executor.resumeRule(ruleId) {
                calls.resumed += 1;
            } catch { }
        } else {
            try executor.pauseRule(ruleId) {
                calls.paused += 1;
            } catch { }
        }
    }

    function cancel(uint256 ruleSeed_) external {
        if (ruleIds.length == 0 || ruleSeed_ % CANCEL_ODDS != 0) return;
        uint256 ruleId = ruleIds[ruleSeed_ % ruleIds.length];
        vm.prank(executor.getRule(ruleId).owner);
        try executor.cancelRule(ruleId) {
            calls.cancelled += 1;
        } catch { }
    }

    function warp(uint256 secondsSeed_) external {
        if (secondsSeed_ % 2 == 0) {
            uint256 nextMidnight = (block.timestamp / 1 days + 1) * 1 days;
            _warpTo(nextMidnight - bound(secondsSeed_ >> 1, 1, MIDNIGHT_SLACK));
        } else {
            _warpTo(block.timestamp + bound(secondsSeed_ >> 1, 1, MAX_WARP));
        }
    }

    function stressFunds(uint256 ownerSeed_, uint256 modeSeed_) external {
        address ruleOwner = owners[ownerSeed_ % owners.length];
        uint256 mode = modeSeed_ % 3;
        if (mode == 0) {
            uint256 amount = modeSeed_ >> 8 & 1 == 0 ? type(uint256).max : bound(modeSeed_ >> 16, 0, MAX_PER_DAY_USDC * ONE_USDC);
            vm.prank(ruleOwner);
            usdc.approve(address(executor), amount);
            calls.allowanceChanged += 1;
        } else if (mode == 1) {
            uint256 share = usdc.balanceOf(ruleOwner) / SINK_SHARE_DIVISOR;
            vm.prank(ruleOwner);
            usdc.transfer(sink, share);
            calls.fundsMoved += 1;
        } else {
            failNextTransfer = true;
        }
    }

    function _fire(uint256 ruleId, uint256 observedSeed_, bytes32 key) private {
        uint256 observed = bound(observedSeed_, 0, MAX_OBSERVED_USDC * ONE_USDC);
        RuleView memory rule = executor.getRule(ruleId);
        FireSnapshot memory snap = FireSnapshot({
            inactive: rule.cancelled || rule.paused || block.timestamp >= rule.expiresAt,
            keyUsedBefore: executor.usedTriggerKey(ruleId, key),
            recipientBefore: usdc.balanceOf(rule.recipient),
            ownerBefore: usdc.balanceOf(rule.owner),
            supplyHeldBefore: _heldByRuleParties(rule)
        });
        if (failNextTransfer) usdc.setFailTransfers(true);
        vm.recordLogs();
        bytes memory payload = abi.encodeCall(AlkawariExecutor.onTrigger, (address(0), ruleId, observed, key));
        bool delivered = proxy.deliver(address(executor), engine, CALLBACK_GAS, payload);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        if (failNextTransfer) {
            usdc.setFailTransfers(false);
            failNextTransfer = false;
        }
        if (!delivered) violations.callbackReverted += 1;
        _settle(ruleId, key, rule, snap, logs);
    }

    function _settle(uint256 ruleId_, bytes32 key_, RuleView memory rule_, FireSnapshot memory snap_, Vm.Log[] memory logs_)
        private
    {
        (bool refused, uint8 reason, bool executed, uint256 executedAmount) = _outcome(logs_);
        uint256 recipientAfter = usdc.balanceOf(rule_.recipient);
        uint256 ownerAfter = usdc.balanceOf(rule_.owner);
        uint256 pulled = recipientAfter - snap_.recipientBefore;
        calls.fired += 1;
        if (refused) {
            calls.refusedByReason[reason] += 1;
            if (recipientAfter != snap_.recipientBefore || ownerAfter != snap_.ownerBefore) violations.refusalMoved += 1;
            if (_heldByRuleParties(rule_) != snap_.supplyHeldBefore) violations.refusalMoved += 1;
            return;
        }
        if (executed) calls.executed += 1;
        else calls.notified += 1;
        if (pulled == 0) return;
        if (!executed || executedAmount != pulled || snap_.ownerBefore - ownerAfter != pulled) violations.unaccountedMove += 1;
        if (snap_.inactive) violations.pulledWhileInactive += 1;
        if (snap_.keyUsedBefore || paidKey[ruleId_][key_]) violations.paidTwice += 1;
        paidKey[ruleId_][key_] = true;
        if (pulled > rule_.perRun) violations.overPerRun += 1;
        uint256 today = block.timestamp / 1 days;
        if (pulledOnDay[ruleId_][today] == 0) daysPaid[ruleId_].push(today);
        pulledOnDay[ruleId_][today] += pulled;
        totalPulled += pulled;
    }

    function _outcome(Vm.Log[] memory logs_)
        private
        view
        returns (bool refused_, uint8 reason_, bool executed_, uint256 amount_)
    {
        for (uint256 i; i < logs_.length; ++i) {
            if (logs_[i].emitter != address(executor)) continue;
            if (logs_[i].topics[0] == REFUSED_TOPIC) {
                refused_ = true;
                reason_ = abi.decode(logs_[i].data, (uint8));
            } else if (logs_[i].topics[0] == EXECUTED_TOPIC) {
                executed_ = true;
                amount_ = abi.decode(logs_[i].data, (uint256));
            }
        }
    }

    function _heldByRuleParties(RuleView memory rule_) private view returns (uint256 held_) {
        held_ = usdc.balanceOf(sink);
        for (uint256 i; i < owners.length; ++i) {
            held_ += usdc.balanceOf(owners[i]);
        }
        held_ += usdc.balanceOf(rule_.recipient);
    }

    function _warpTo(uint256 timestamp_) private {
        vm.warp(timestamp_);
        uint256 day = timestamp_ / 1 days;
        if (day != lastDay) calls.daysCrossed += 1;
        lastDay = day;
    }

    function _recipientFor(uint256 ruleId_) private pure returns (address) {
        return address(uint160(uint256(keccak256(abi.encode("alkawari.invariant.recipient", ruleId_)))));
    }

    function _input(uint256 kindSeed_, uint256 sizeSeed_, uint256 capSeed_, uint256 timeSeed_)
        private
        view
        returns (RuleInput memory input_)
    {
        uint256 kind = kindSeed_ % 4;
        input_.actionToken = address(usdc);
        input_.perDay = bound(capSeed_, 1, MAX_PER_DAY_USDC) * ONE_USDC;
        input_.perRun = bound(capSeed_ >> 16, 1, input_.perDay / ONE_USDC) * ONE_USDC;
        input_.maxRuns = uint32(timeSeed_ % (MAX_RUNS + 1));
        if (kind == 3) {
            input_.triggerKind = TriggerKind.SCHEDULE;
            input_.everySeconds = uint64(bound(timeSeed_ >> 8, MIN_SCHEDULE_SECONDS, MAX_SCHEDULE_SECONDS));
            input_.actionKind = ActionKind.SEND_FIXED;
            input_.amount = bound(sizeSeed_, 1, input_.perRun);
            input_.expiresAt = uint64(block.timestamp + bound(timeSeed_ >> 32, 1 hours, MAX_SCHEDULE_EXPIRY));
            return input_;
        }
        input_.triggerKind = TriggerKind.TOKEN_RECEIVED;
        bool local = kindSeed_ >> 8 & 1 == 1;
        input_.triggerChainId = local ? block.chainid : baseChainId;
        input_.triggerToken = local ? address(usdc) : triggerTokenOnBase;
        input_.minAmount = ONE_USDC;
        input_.expiresAt = uint64(block.timestamp + bound(timeSeed_ >> 32, 1 hours, MAX_TOKEN_EXPIRY));
        if (kind == 0) {
            input_.actionKind = ActionKind.SEND_PERCENT;
            input_.percentBps = uint16(bound(sizeSeed_, 1, MAX_BPS));
        } else if (kind == 1) {
            input_.actionKind = ActionKind.SEND_FIXED;
            input_.amount = bound(sizeSeed_, 1, MAX_FIXED_USDC * ONE_USDC);
        } else {
            input_.actionKind = ActionKind.NOTIFY;
            input_.perRun = 0;
            input_.perDay = 0;
        }
    }
}
