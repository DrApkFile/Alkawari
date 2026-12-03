// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { Test } from "forge-std/Test.sol";
import { Deploy } from "../script/Deploy.s.sol";
import { AlkawariEngine } from "../src/AlkawariEngine.sol";
import { AlkawariExecutor } from "../src/AlkawariExecutor.sol";
import { ActionKind, RuleView, RuleInput, TriggerKind } from "../src/AlkawariTypes.sol";
import { MockCallbackProxy } from "./mocks/MockCallbackProxy.sol";
import { MockSystemContract } from "./mocks/MockSystemContract.sol";
import { MockUSDC } from "./mocks/MockUSDC.sol";

contract DeployUnichainTest is Test {
    uint256 internal constant LASNA = 5318007;
    uint256 internal constant BASE_SEPOLIA = 84532;
    uint256 internal constant UNICHAIN_SEPOLIA = 1301;
    address internal constant SYSTEM_ADDRESS = 0x8888888888888888888888888888888888888888;
    address internal constant BASE_PROXY = 0x476F44b11F5C942c58f4c8E3d0300E5710743585;
    address internal constant UNICHAIN_PROXY = 0x775c9B990ADe401060B78D0e98684eEf8d2466C1;
    address internal constant PRE_OMNI_UNICHAIN_PROXY = 0x9299472A6399Fd1027ebF067571Eb3e3D7837FC4;
    address internal constant BASE_USDC = 0x036CbD53842c5426634e7929541eC2318f3dCF7e;
    address internal constant UNICHAIN_USDC = 0x31d0220469e10c4E71834a79b1f276d740d3768F;

    Deploy internal deploy;

    function setUp() public {
        vm.etch(SYSTEM_ADDRESS, address(new MockSystemContract()).code);
        vm.etch(BASE_PROXY, address(new MockCallbackProxy()).code);
        vm.etch(UNICHAIN_PROXY, address(new MockCallbackProxy()).code);
        vm.etch(UNICHAIN_USDC, address(new MockUSDC()).code);
        deploy = new Deploy();
    }

    function _unichainExecutor(address engine_) private returns (AlkawariExecutor) {
        vm.chainId(UNICHAIN_SEPOLIA);
        return AlkawariExecutor(payable(deploy.deployExecutor(UNICHAIN_PROXY, engine_, UNICHAIN_USDC, 6, 0)));
    }

    function test_crossChainSendFixedInputTriggersOnBaseSepoliaUsdcAndSendsUnichainUsdc() public {
        RuleInput memory input = deploy.crossChainSendFixedInput(makeAddr("savings"), 1e6, 2e6, 4e6, 1_800_000_000);
        assertEq(input.triggerKind, TriggerKind.TOKEN_RECEIVED);
        assertEq(input.triggerChainId, BASE_SEPOLIA);
        assertEq(input.triggerToken, BASE_USDC);
        assertEq(input.minAmount, 0);
        assertEq(input.actionKind, ActionKind.SEND_FIXED);
        assertEq(input.actionToken, UNICHAIN_USDC);
        assertEq(input.recipient, makeAddr("savings"));
        assertEq(input.amount, 1e6);
        assertEq(input.perRun, 2e6);
        assertEq(input.perDay, 4e6);
        assertEq(input.expiresAt, 1_800_000_000);
    }

    function test_unichainExecutorPairsBaseSepoliaUsdcWithUnichainUsdcAtSixDecimals() public {
        AlkawariExecutor executor = _unichainExecutor(makeAddr("engine"));
        assertEq(executor.triggerEquivalent(BASE_SEPOLIA, BASE_USDC), UNICHAIN_USDC);
        assertEq(executor.triggerEquivalent(UNICHAIN_SEPOLIA, UNICHAIN_USDC), UNICHAIN_USDC);
        assertEq(executor.tokenDecimals(UNICHAIN_USDC), 6);
    }

    function test_createsTheCrossChainRuleOnTheUnichainExecutorAndTheEngineAcceptsIt() public {
        vm.chainId(LASNA);
        address engine = deploy.deployEngine(0);
        AlkawariExecutor executor = _unichainExecutor(engine);
        vm.chainId(LASNA);
        deploy.addExecutor(engine, UNICHAIN_SEPOLIA, address(executor));
        assertTrue(AlkawariEngine(payable(engine)).isExecutor(UNICHAIN_SEPOLIA, address(executor)));
        vm.chainId(UNICHAIN_SEPOLIA);
        uint256 ruleId = deploy.createCrossChainSendFixedRule(address(executor), makeAddr("savings"), 1e6, 1e6, 2e6);
        RuleView memory rule = executor.getRule(ruleId);
        assertEq(rule.actionKind, ActionKind.SEND_FIXED);
        assertEq(rule.actionToken, UNICHAIN_USDC);
        assertEq(rule.amount, 1e6);
        assertEq(rule.subscriptionKey, keccak256(abi.encode(BASE_SEPOLIA, BASE_USDC, rule.owner)));
    }

    function test_refusesAMismatchedBaseSepoliaUsdcDecimalsValue() public {
        vm.chainId(UNICHAIN_SEPOLIA);
        vm.expectRevert(abi.encodeWithSelector(Deploy.UnexpectedDecimals.selector, uint8(18), uint8(6)));
        deploy.deployExecutor(UNICHAIN_PROXY, makeAddr("engine"), UNICHAIN_USDC, 18, 0);
    }

    function test_refusesThePreOmniUnichainProxy() public {
        vm.chainId(UNICHAIN_SEPOLIA);
        vm.expectRevert(abi.encodeWithSelector(Deploy.ProxyNotPinned.selector, PRE_OMNI_UNICHAIN_PROXY, UNICHAIN_PROXY));
        deploy.deployExecutor(PRE_OMNI_UNICHAIN_PROXY, makeAddr("engine"), UNICHAIN_USDC, 6, 0);
    }

    function test_refusesAnUnpinnedUnichainUsdc() public {
        vm.chainId(UNICHAIN_SEPOLIA);
        address other = address(new MockUSDC());
        vm.expectRevert(abi.encodeWithSelector(Deploy.TokenNotPinned.selector, other, UNICHAIN_USDC));
        deploy.deployExecutor(UNICHAIN_PROXY, makeAddr("engine"), other, 6, 0);
    }

    function test_refusesACrossChainRuleOnAnExecutorWithoutTheBaseSepoliaTrigger() public {
        vm.chainId(BASE_SEPOLIA);
        address baseExecutor = deploy.deployExecutor(BASE_PROXY, makeAddr("engine"), address(new MockUSDC()), 6, 0);
        vm.chainId(UNICHAIN_SEPOLIA);
        vm.expectRevert(abi.encodeWithSelector(Deploy.CrossChainTriggerMissing.selector, baseExecutor));
        deploy.createCrossChainSendFixedRule(baseExecutor, makeAddr("savings"), 1e6, 1e6, 2e6);
    }

    function test_refusesTheCrossChainRuleOffUnichainSepolia() public {
        vm.chainId(BASE_SEPOLIA);
        vm.expectRevert(abi.encodeWithSelector(Deploy.WrongChain.selector, UNICHAIN_SEPOLIA, BASE_SEPOLIA));
        deploy.createCrossChainSendFixedRule(makeAddr("executor"), makeAddr("savings"), 1e6, 1e6, 2e6);
    }
}
