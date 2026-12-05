// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {Test, console2} from "forge-std/Test.sol";
import {IPayable} from "@reactive/src/interfaces/IPayable.sol";
import {AlkawariGoals} from "../../src/AlkawariGoals.sol";
import {TriggerKind, TriggerTokenConfig} from "../../src/AlkawariTypes.sol";
import {GoalItemInput, GoalPlanInput} from "../../src/goals/GoalTypes.sol";
import {IERC20Minimal} from "../../src/IAlkawari.sol";

interface IGoalForkApproval {
    function approve(address spender_, uint256 amount_) external returns (bool);
}

contract GoalsRealUsdcTest is Test {
    address internal token;
    address internal proxy;
    address internal owner;
    address internal engine;
    AlkawariGoals internal goals;

    function setUp() public {
        if (block.chainid != 84532 && block.chainid != 1301) {
            vm.skip(true);
            return;
        }
        token = block.chainid == 84532
            ? 0x036CbD53842c5426634e7929541eC2318f3dCF7e
            : 0x31d0220469e10c4E71834a79b1f276d740d3768F;
        proxy = block.chainid == 84532
            ? 0x476F44b11F5C942c58f4c8E3d0300E5710743585
            : 0x775c9B990ADe401060B78D0e98684eEf8d2466C1;
        owner = makeAddr("fork-goals-owner");
        engine = makeAddr("fork-callback-engine");
        address[] memory tokens = new address[](1);
        tokens[0] = token;
        TriggerTokenConfig[] memory pairs = new TriggerTokenConfig[](1);
        pairs[0] = TriggerTokenConfig(block.chainid, token, token, 6);
        goals = new AlkawariGoals(IPayable(payable(proxy)), engine, token, tokens, pairs);
        deal(token, owner, 20e6);
        vm.prank(owner);
        IGoalForkApproval(token).approve(address(goals), 10e6);
    }

    function test_G13_fourColdRealUsdcPaymentsAndCompletionFitTheCallbackBudget() public {
        _checkPayments(false);
    }

    function test_G13_fourColdRecurringBillsWithNewPeriodCountersFitTheCallbackBudget() public {
        _checkPayments(true);
    }

    function _checkPayments(bool recurring_) private {
        GoalItemInput[] memory items = new GoalItemInput[](4);
        for (uint256 i; i < items.length; ++i) {
            items[i] = GoalItemInput(vm.toString(i), makeAddr(vm.toString(i)), 1e6, recurring_ ? 1 days : 0);
        }
        GoalPlanInput memory input = GoalPlanInput(
            TriggerKind.TOKEN_RECEIVED,
            uint64(block.chainid),
            token,
            0,
            0,
            4e6,
            10e6,
            uint64(vm.getBlockTimestamp() + 7 days),
            10e6,
            10e6,
            0,
            sha256("controlled real USDC fork review")
        );
        vm.prank(owner);
        uint256 id = goals.createPlan(input, items);
        if (recurring_) vm.warp(vm.getBlockTimestamp() + 1 days);
        address legacyImplementation =
            address(uint160(uint256(vm.load(token, keccak256("org.zeppelinos.proxy.implementation")))));
        address standardImplementation =
            address(uint160(uint256(vm.load(token, bytes32(uint256(keccak256("eip1967.proxy.implementation")) - 1)))));
        if (legacyImplementation != address(0)) vm.cool(legacyImplementation);
        if (standardImplementation != address(0)) vm.cool(standardImplementation);
        vm.cool(address(goals));
        vm.cool(token);
        vm.prank(proxy);
        uint256 before = gasleft();
        (bool ok,) = address(goals).call{gas: 750_000}(
            abi.encodeCall(goals.onTrigger, (engine, id, 4e6, keccak256("fork-payment")))
        );
        console2.log("Real USDC goals callback gas", before - gasleft());
        assertTrue(ok);
        assertEq(goals.getPlan(id).completed, !recurring_);
        assertEq(goals.getPlan(id).totalPaid, 4e6);
        assertEq(IERC20Minimal(token).balanceOf(owner), 16e6);
        for (uint256 i; i < items.length; ++i) assertEq(IERC20Minimal(token).balanceOf(items[i].recipient), 1e6);
    }
}
