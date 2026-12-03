// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { CommonBase } from "forge-std/Base.sol";
import { StdUtils } from "forge-std/StdUtils.sol";
import { Vm } from "forge-std/Vm.sol";
import { IReactive } from "@reactive/src/interfaces/IReactive.sol";
import { AlkawariExecutor } from "../../src/AlkawariExecutor.sol";
import { IAlkawariCallback } from "../../src/IAlkawari.sol";
import { ActionKind, RuleInput, TriggerKind } from "../../src/AlkawariTypes.sol";
import { EngineHarness } from "../harness/EngineHarness.sol";
import { ReactiveLogs } from "../ReactiveLogs.sol";

contract EngineHandler is ReactiveLogs {
    uint256 internal constant ONE_USDC = 1e6;
    uint256 internal constant KINDS = 4;
    uint256 internal constant TOKEN_IDS = 4;
    uint256 internal constant MAX_VALUE_USDC = 50;
    uint256 internal constant MIN_SCHEDULE_SECONDS = 120;
    uint256 internal constant MAX_SCHEDULE_SECONDS = 1 days;
    uint256 internal constant MAX_EXPIRY = 7 days;
    uint256 internal constant MAX_WARP = 2 days;
    address internal constant SYSTEM_ADDRESS = 0x8888888888888888888888888888888888888888;

    EngineHarness public immutable harness;
    AlkawariExecutor public immutable executor;
    address public immutable token;
    address public immutable nft;
    address[] internal owners;

    uint256[] public ruleIds;
    mapping(uint256 ruleId => uint8 kind) public kindOf;
    uint256 public wrongPath;
    uint256 public forwardedWatches;
    uint256 public forwardedTriggers;
    uint256 public cancels;
    uint256 internal txCounter;

    constructor(EngineHarness harness_, AlkawariExecutor executor_, address token_, address nft_, address[] memory owners_) {
        nft = nft_;
        harness = harness_;
        executor = executor_;
        token = token_;
        owners = owners_;
    }

    function ruleCountSeen() external view returns (uint256) {
        return ruleIds.length;
    }

    function create(uint256 ownerSeed_, uint256 kindSeed_, uint256 sizeSeed_, uint256 timeSeed_) external {
        address ruleOwner = owners[ownerSeed_ % owners.length];
        RuleInput memory input = _input(kindSeed_ % KINDS, sizeSeed_, timeSeed_);
        vm.recordLogs();
        vm.prank(ruleOwner);
        try executor.createRule(input) returns (uint256 ruleId) {
            ruleIds.push(ruleId);
            kindOf[ruleId] = input.triggerKind;
            _relay(vm.getRecordedLogs());
        } catch { }
    }

    function cancel(uint256 ruleSeed_) external {
        if (ruleIds.length == 0) return;
        uint256 ruleId = ruleIds[ruleSeed_ % ruleIds.length];
        vm.recordLogs();
        vm.prank(executor.getRule(ruleId).owner);
        try executor.cancelRule(ruleId) {
            cancels += 1;
            _relay(vm.getRecordedLogs());
        } catch { }
    }

    function warp(uint256 secondsSeed_) external {
        vm.warp(block.timestamp + bound(secondsSeed_, 1, MAX_WARP));
    }

    function cron() external {
        _reactAndCheck(_cronLog(), TriggerKind.SCHEDULE);
    }

    function approval(uint256 ownerSeed_, uint256 valueSeed_, bool nftShape_) external {
        address from = owners[ownerSeed_ % owners.length];
        uint256 value = bound(valueSeed_, 0, MAX_VALUE_USDC * ONE_USDC);
        IReactive.LogRecord memory log = nftShape_
            ? _erc721Log(APPROVAL_TOPIC0, token, from, address(this), ++txCounter)
            : _approvalLog(token, from, address(this), value, ++txCounter);
        _reactAndCheck(log, TriggerKind.APPROVAL_GIVEN);
    }

    function transfer(uint256 ownerSeed_, uint256 valueSeed_, bool fromOwner_) external {
        address who = owners[ownerSeed_ % owners.length];
        uint256 value = bound(valueSeed_, 0, MAX_VALUE_USDC * ONE_USDC);
        IReactive.LogRecord memory log = _transferLog(block.chainid, token, who, value, ++txCounter);
        if (fromOwner_) (log.topic1, log.topic2) = (uint256(uint160(who)), uint256(uint160(address(this))));
        _reactAndCheck(log, TriggerKind.TOKEN_RECEIVED);
    }

    function nftSent(uint256 ownerSeed_, uint256 tokenSeed_, bool erc20Shape_) external {
        address from = owners[ownerSeed_ % owners.length];
        IReactive.LogRecord memory log = _erc721Log(TRANSFER_TOPIC0, nft, from, address(this), ++txCounter);
        log.topic3 = tokenSeed_ % TOKEN_IDS;
        if (erc20Shape_) (log.opCode, log.topic3, log.data) = (3, 0, abi.encode(tokenSeed_));
        _reactAndCheck(log, erc20Shape_ ? TriggerKind.TOKEN_RECEIVED : TriggerKind.NFT_SENT);
    }

    function _reactAndCheck(IReactive.LogRecord memory log_, uint8 expectedKind_) private {
        vm.recordLogs();
        vm.prank(SYSTEM_ADDRESS);
        harness.react(log_);
        CallbackRequest[] memory sent = _callbackRequests(vm.getRecordedLogs());
        for (uint256 i; i < sent.length; ++i) {
            bool watch = bytes4(sent[i].payload) == IAlkawariCallback.onWatch.selector;
            uint256 ruleId = _ruleOf(sent[i].payload);
            if (kindOf[ruleId] != expectedKind_) wrongPath += 1;
            bool watchKind = expectedKind_ == TriggerKind.APPROVAL_GIVEN || expectedKind_ == TriggerKind.NFT_SENT;
            if (watch != watchKind) wrongPath += 1;
            if (watch) forwardedWatches += 1;
            else forwardedTriggers += 1;
        }
    }

    function _relay(Vm.Log[] memory logs_) private {
        vm.startPrank(SYSTEM_ADDRESS);
        for (uint256 i; i < logs_.length; ++i) {
            if (logs_[i].emitter == address(executor)) harness.react(_toRecord(logs_[i]));
        }
        vm.stopPrank();
    }

    function _ruleOf(bytes memory payload_) private pure returns (uint256 ruleId_) {
        assembly {
            ruleId_ := mload(add(payload_, 68))
        }
    }

    function _input(uint256 kind_, uint256 sizeSeed_, uint256 timeSeed_) private view returns (RuleInput memory input_) {
        input_.actionKind = ActionKind.NOTIFY;
        input_.expiresAt = uint64(block.timestamp + bound(timeSeed_, 1 hours, MAX_EXPIRY));
        if (kind_ == 0) {
            input_.triggerKind = TriggerKind.SCHEDULE;
            input_.everySeconds = uint64(bound(timeSeed_ >> 64, MIN_SCHEDULE_SECONDS, MAX_SCHEDULE_SECONDS));
            return input_;
        }
        input_.triggerChainId = block.chainid;
        if (kind_ == 3) {
            input_.triggerKind = TriggerKind.NFT_SENT;
            input_.triggerToken = nft;
            return input_;
        }
        input_.triggerKind = kind_ == 1 ? TriggerKind.TOKEN_RECEIVED : TriggerKind.APPROVAL_GIVEN;
        input_.triggerToken = token;
        input_.minAmount = bound(sizeSeed_, 0, MAX_VALUE_USDC * ONE_USDC);
    }
}
