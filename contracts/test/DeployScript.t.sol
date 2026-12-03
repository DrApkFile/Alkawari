// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { Test } from "forge-std/Test.sol";
import { Deploy } from "../script/Deploy.s.sol";
import { AlkawariEngine } from "../src/AlkawariEngine.sol";
import { AlkawariExecutor } from "../src/AlkawariExecutor.sol";
import { ActionKind, RuleView, TriggerKind } from "../src/AlkawariTypes.sol";
import { DemoNFT } from "../src/demo/DemoNFT.sol";
import { MockCallbackProxy } from "./mocks/MockCallbackProxy.sol";
import { MockSystemContract } from "./mocks/MockSystemContract.sol";
import { MockUSDC } from "./mocks/MockUSDC.sol";

contract EighteenDecimalToken {
    uint8 public constant decimals = 18;
}

contract DeployScriptTest is Test {
    uint256 internal constant LASNA = 5318007;
    uint256 internal constant BASE_SEPOLIA = 84532;
    address internal constant SYSTEM_ADDRESS = 0x8888888888888888888888888888888888888888;
    address internal constant PINNED_PROXY = 0x476F44b11F5C942c58f4c8E3d0300E5710743585;

    Deploy internal deploy;
    MockUSDC internal usdc;

    function setUp() public {
        vm.etch(SYSTEM_ADDRESS, address(new MockSystemContract()).code);
        vm.etch(PINNED_PROXY, address(new MockCallbackProxy()).code);
        deploy = new Deploy();
        usdc = new MockUSDC();
    }

    function test_deploysEngineAndExecutorThenCreatesNotifyAndSendFixedRules() public {
        vm.chainId(LASNA);
        address engine = deploy.deployEngine(0);
        vm.chainId(BASE_SEPOLIA);
        address executor = deploy.deployExecutor(PINNED_PROXY, engine, address(usdc), 6, 0);
        assertEq(AlkawariExecutor(payable(executor))._CALLBACK_SENDER(), engine);
        assertEq(AlkawariExecutor(payable(executor)).triggerEquivalent(BASE_SEPOLIA, address(usdc)), address(usdc));
        vm.chainId(LASNA);
        deploy.addExecutor(engine, BASE_SEPOLIA, executor);
        assertTrue(AlkawariEngine(payable(engine)).isExecutor(BASE_SEPOLIA, executor));
        vm.chainId(BASE_SEPOLIA);
        uint256 notifyId = deploy.createNotifyRule(executor, address(usdc), 1e6);
        RuleView memory notifyRule = AlkawariExecutor(payable(executor)).getRule(notifyId);
        assertEq(notifyRule.actionKind, ActionKind.NOTIFY);
        assertEq(notifyRule.expiresAt, block.timestamp + 7 days);
        uint256 fixedId = deploy.createSendFixedRule(executor, address(usdc), makeAddr("savings"), 1e6, 5e6, 10e6);
        RuleView memory fixedRule = AlkawariExecutor(payable(executor)).getRule(fixedId);
        assertEq(fixedRule.amount, 1e6);
        assertEq(fixedRule.recipient, makeAddr("savings"));
        assertEq(fixedRule.owner, notifyRule.owner);
    }

    function test_W48_deploysADemoNftAndCreatesApprovalAndNftWatchRulesForTheSender() public {
        vm.chainId(LASNA);
        address engine = deploy.deployEngine(0);
        vm.chainId(BASE_SEPOLIA);
        address executor = deploy.deployExecutor(PINNED_PROXY, engine, address(usdc), 6, 0);
        DemoNFT nft = DemoNFT(deploy.deployDemoNft());
        assertEq(nft.ownerOf(1), nft.ownerOf(2));
        assertEq(nft.symbol(), "DEMO");
        uint256 approvalId = deploy.createApprovalWatchRule(executor, address(usdc), 2e6);
        uint256 nftId = deploy.createNftWatchRule(executor, address(nft));
        RuleView memory approval = AlkawariExecutor(payable(executor)).getRule(approvalId);
        RuleView memory watch = AlkawariExecutor(payable(executor)).getRule(nftId);
        assertEq(approval.triggerKind, TriggerKind.APPROVAL_GIVEN);
        assertEq(approval.minAmount, 2e6);
        assertEq(watch.triggerKind, TriggerKind.NFT_SENT);
        assertEq(watch.triggerContract, address(nft));
        assertEq(watch.owner, nft.ownerOf(1));
        assertEq(watch.expiresAt, block.timestamp + 7 days);
    }

    function test_refusesAnExecutorWhoseUsdcIsNotSixDecimals() public {
        vm.chainId(BASE_SEPOLIA);
        address token = address(new EighteenDecimalToken());
        vm.expectRevert(abi.encodeWithSelector(Deploy.UnexpectedDecimals.selector, uint8(18), uint8(6)));
        deploy.deployExecutor(PINNED_PROXY, makeAddr("engine"), token, 6, 0);
    }

    function test_refusesAProxyOtherThanThePinnedBaseSepoliaProxy() public {
        vm.chainId(BASE_SEPOLIA);
        address other = makeAddr("otherProxy");
        vm.expectRevert(abi.encodeWithSelector(Deploy.ProxyNotPinned.selector, other, PINNED_PROXY));
        deploy.deployExecutor(other, makeAddr("engine"), address(usdc), 6, 0);
    }

    function test_refusesEachStepOnTheWrongChain() public {
        vm.expectRevert(abi.encodeWithSelector(Deploy.WrongChain.selector, LASNA, block.chainid));
        deploy.deployEngine(0);
        vm.chainId(LASNA);
        vm.expectRevert(abi.encodeWithSelector(Deploy.WrongChain.selector, BASE_SEPOLIA, LASNA));
        deploy.deployExecutor(PINNED_PROXY, makeAddr("engine"), address(usdc), 6, 0);
    }
}
