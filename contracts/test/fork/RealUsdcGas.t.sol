// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { Test, console2 } from "forge-std/Test.sol";
import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { AlkawariExecutor } from "../../src/AlkawariExecutor.sol";
import { AlkawariLimits, Environment } from "../../src/AlkawariLimits.sol";
import { ActionKind, RuleView, RuleInput, TriggerKind, TriggerTokenConfig } from "../../src/AlkawariTypes.sol";
import { IERC20Minimal } from "../../src/IAlkawari.sol";

interface IApprove {
    function approve(address spender_, uint256 amount_) external returns (bool);
}

contract RealUsdcGasTest is Test {
    uint256 internal constant BASE_SEPOLIA = 84532;
    uint256 internal constant PINNED_FORK_BLOCK = 64_130_906;
    address internal constant USDC = 0x036CbD53842c5426634e7929541eC2318f3dCF7e;
    address internal constant CALLBACK_PROXY = 0x476F44b11F5C942c58f4c8E3d0300E5710743585;
    uint8 internal constant USDC_DECIMALS = 6;
    uint256 internal constant OBSERVED_FORWARDED_GAS = 122_000;
    uint256 internal constant PREVIOUS_CALLBACK_GAS_LIMIT = 300_000;
    uint256 internal constant SCALED_FORWARDED_GAS =
        OBSERVED_FORWARDED_GAS * AlkawariLimits.CALLBACK_GAS_LIMIT / PREVIOUS_CALLBACK_GAS_LIMIT;
    uint256 internal constant SEND_AMOUNT = 1e6;
    bytes32 internal constant KEY = keccak256("fork-trigger");

    AlkawariExecutor internal executor;
    address internal engine = makeAddr("engine");
    address internal owner = makeAddr("owner");
    address internal recipient = makeAddr("freshRecipient");
    uint256 internal ruleId;

    function setUp() public {
        if (block.chainid != BASE_SEPOLIA) {
            vm.skip(true);
            return;
        }
        vm.rollFork(PINNED_FORK_BLOCK);
        address[] memory actionTokens = new address[](1);
        actionTokens[0] = USDC;
        TriggerTokenConfig[] memory triggerTokens = new TriggerTokenConfig[](1);
        triggerTokens[0] = TriggerTokenConfig(BASE_SEPOLIA, USDC, USDC, USDC_DECIMALS);
        executor = new AlkawariExecutor(
            IPayable(payable(CALLBACK_PROXY)), engine, Environment.Testnet, actionTokens, triggerTokens
        );
        deal(USDC, owner, 100 * SEND_AMOUNT);
        vm.startPrank(owner);
        IApprove(USDC).approve(address(executor), type(uint256).max);
        ruleId = executor.createRule(_sendFixedRule());
        vm.stopPrank();
        assertEq(IERC20Minimal(USDC).balanceOf(recipient), 0, "recipient must be fresh");
    }

    function test_D13_realUsdcRuleExecutesWithinTheScaledForwardedGas_onTriggerUsed149004Gas() public {
        (bool ok, uint256 used) = _callOnTrigger(SCALED_FORWARDED_GAS);
        console2.log("forwarded gas budget:", SCALED_FORWARDED_GAS);
        console2.log("onTrigger gas used (real USDC, fresh recipient):", used);
        assertTrue(ok, "callback reverted");
        assertEq(IERC20Minimal(USDC).balanceOf(recipient), SEND_AMOUNT);
        assertEq(executor.getRule(ruleId).runs, 1);
        assertTrue(executor.usedTriggerKey(ruleId, KEY));
    }

    function test_D13_callbackRevertsWithNoStateChangeAtTheObserved122kForwardedGas() public {
        uint256 ownerBefore = IERC20Minimal(USDC).balanceOf(owner);
        (bool ok,) = _callOnTrigger(OBSERVED_FORWARDED_GAS);
        assertFalse(ok, "callback unexpectedly succeeded at the observed budget");
        RuleView memory rule = executor.getRule(ruleId);
        assertEq(rule.runs, 0);
        assertEq(rule.spentInDay, 0);
        assertFalse(executor.usedTriggerKey(ruleId, KEY));
        assertEq(IERC20Minimal(USDC).balanceOf(recipient), 0);
        assertEq(IERC20Minimal(USDC).balanceOf(owner), ownerBefore);
    }

    function _callOnTrigger(uint256 gas_) private returns (bool ok_, uint256 used_) {
        bytes memory payload = abi.encodeCall(executor.onTrigger, (engine, ruleId, 0, KEY));
        vm.cool(USDC);
        vm.cool(address(executor));
        vm.prank(CALLBACK_PROXY);
        uint256 before = gasleft();
        (ok_,) = address(executor).call{ gas: gas_ }(payload);
        used_ = before - gasleft();
    }

    function _sendFixedRule() private view returns (RuleInput memory input_) {
        input_.triggerKind = TriggerKind.TOKEN_RECEIVED;
        input_.triggerChainId = BASE_SEPOLIA;
        input_.triggerToken = USDC;
        input_.actionKind = ActionKind.SEND_FIXED;
        input_.actionToken = USDC;
        input_.recipient = recipient;
        input_.amount = SEND_AMOUNT;
        input_.perRun = 5 * SEND_AMOUNT;
        input_.perDay = 10 * SEND_AMOUNT;
        input_.expiresAt = uint64(block.timestamp + 30 days);
    }
}
