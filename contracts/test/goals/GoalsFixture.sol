// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {Vm} from "forge-std/Test.sol";
import {IPayable} from "@reactive/src/interfaces/IPayable.sol";
import {AlkawariEngine} from "../../src/AlkawariEngine.sol";
import {AlkawariGoals} from "../../src/AlkawariGoals.sol";
import {Environment, AlkawariLimits} from "../../src/AlkawariLimits.sol";
import {TriggerKind, TriggerTokenConfig} from "../../src/AlkawariTypes.sol";
import {GoalItemInput, GoalPlanInput, GoalPolicy, GoalReason} from "../../src/goals/GoalTypes.sol";
import {MockSystemContract} from "../mocks/MockSystemContract.sol";
import {MockCallbackProxy} from "../mocks/MockCallbackProxy.sol";
import {ReactiveLogs} from "../ReactiveLogs.sol";
import {GoalTokenMock} from "./GoalTokenMock.sol";

abstract contract GoalsFixture is ReactiveLogs {
    uint256 internal constant UNIT = 1e6;
    uint256 internal constant START = 1_795_000_000;
    uint256 internal constant BASE = 84532;
    address internal constant SYSTEM = 0x8888888888888888888888888888888888888888;
    AlkawariGoals internal goals;
    AlkawariEngine internal engine;
    GoalTokenMock internal token;
    MockCallbackProxy internal proxy;
    address internal owner;
    address internal landlord;
    address internal trip;
    address internal savings;
    address internal originToken;

    function setUp() public virtual {
        vm.warp(START);
        owner = makeAddr("goal-owner");
        landlord = makeAddr("landlord");
        trip = makeAddr("trip");
        savings = makeAddr("savings");
        originToken = makeAddr("origin-usdc");
        vm.etch(SYSTEM, address(new MockSystemContract()).code);
        engine = new AlkawariEngine(Environment.Testnet);
        proxy = new MockCallbackProxy();
        token = new GoalTokenMock();
        address[] memory tokens = new address[](1);
        tokens[0] = address(token);
        TriggerTokenConfig[] memory pairs = new TriggerTokenConfig[](1);
        pairs[0] = TriggerTokenConfig(BASE, originToken, address(token), 6);
        goals = new AlkawariGoals(IPayable(payable(address(proxy))), address(engine), address(token), tokens, pairs);
        engine.addExecutor(block.chainid, address(goals));
        token.mint(owner, 100 * UNIT);
        vm.prank(owner);
        token.approve(address(goals), type(uint256).max);
    }

    function _input() internal view returns (GoalPlanInput memory input_) {
        GoalPolicy memory policy = goals.getWalletPolicy(owner);
        input_ = GoalPlanInput(
            TriggerKind.TOKEN_RECEIVED,
            uint64(BASE),
            originToken,
            0,
            0,
            10 * UNIT,
            10 * UNIT,
            uint64(vm.getBlockTimestamp() + 30 days),
            policy.version == 0 ? 10 * UNIT : policy.perDay,
            policy.protectedBalance,
            policy.version,
            sha256("reviewed goal plan")
        );
    }

    function _entries() internal view returns (GoalItemInput[] memory items_) {
        items_ = new GoalItemInput[](3);
        items_[0] = GoalItemInput("rent", landlord, 3 * UNIT, 1 days);
        items_[1] = GoalItemInput("trip", trip, 5 * UNIT, 0);
        items_[2] = GoalItemInput("savings", savings, 20 * UNIT, 0);
    }

    function _oneGoal(uint256 target_) internal view returns (GoalItemInput[] memory items_) {
        items_ = new GoalItemInput[](1);
        items_[0] = GoalItemInput("trip", trip, target_, 0);
    }

    function _create(GoalPlanInput memory input_, GoalItemInput[] memory items_) internal returns (uint256) {
        vm.prank(owner);
        return goals.createPlan(input_, items_);
    }

    function _deliver(uint256 id_, uint256 observed_, bytes32 key_) internal {
        bytes memory data = abi.encodeCall(goals.onTrigger, (address(0), id_, observed_, key_));
        assertTrue(proxy.deliver(address(goals), address(engine), AlkawariLimits.CALLBACK_GAS_LIMIT, data));
    }

    function _refusal(uint256 id_, bytes32 key_, GoalReason reason_) internal {
        vm.expectEmit(address(goals));
        emit GoalStateEvents.GoalRunRefused(id_, key_, reason_);
    }

    function _relay(Vm.Log[] memory logs_) internal {
        for (uint256 i; i < logs_.length; ++i) {
            if (logs_[i].emitter != address(goals)) continue;
            vm.prank(SYSTEM);
            engine.react(_toRecord(logs_[i]));
        }
    }
}

interface GoalStateEvents {
    event GoalRunRefused(uint256 indexed planId, bytes32 indexed triggerKey, GoalReason reason);
}
