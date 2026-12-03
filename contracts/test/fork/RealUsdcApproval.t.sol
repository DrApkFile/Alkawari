// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { console2 } from "forge-std/Test.sol";
import { Vm } from "forge-std/Vm.sol";
import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { AlkawariEngine } from "../../src/AlkawariEngine.sol";
import { AlkawariExecutor } from "../../src/AlkawariExecutor.sol";
import { Environment } from "../../src/AlkawariLimits.sol";
import { ActionKind, RuleInput, TriggerKind, TriggerTokenConfig } from "../../src/AlkawariTypes.sol";
import { MockSystemContract } from "../mocks/MockSystemContract.sol";
import { ReactiveLogs } from "../ReactiveLogs.sol";

interface ICircleUsdc {
    function approve(address spender_, uint256 amount_) external returns (bool);
    function transferFrom(address from_, address to_, uint256 amount_) external returns (bool);
}

contract RealUsdcApprovalTest is ReactiveLogs {
    uint256 internal constant BASE_SEPOLIA = 84532;
    uint256 internal constant PINNED_FORK_BLOCK = 64_130_906;
    address internal constant USDC = 0x036CbD53842c5426634e7929541eC2318f3dCF7e;
    address internal constant CALLBACK_PROXY = 0x476F44b11F5C942c58f4c8E3d0300E5710743585;
    address payable internal constant SYSTEM_ADDRESS = payable(0x8888888888888888888888888888888888888888);
    uint8 internal constant USDC_DECIMALS = 6;
    uint256 internal constant THRESHOLD = 2e6;
    uint256 internal constant APPROVED = 3e6;

    AlkawariEngine internal engine;
    AlkawariExecutor internal executor;
    address internal owner = makeAddr("owner");
    address internal spender = makeAddr("spender");
    uint256 internal ruleId;

    function setUp() public {
        if (block.chainid != BASE_SEPOLIA) {
            vm.skip(true);
            return;
        }
        vm.rollFork(PINNED_FORK_BLOCK);
        vm.etch(SYSTEM_ADDRESS, address(new MockSystemContract()).code);
        engine = new AlkawariEngine(Environment.Testnet);
        address[] memory actionTokens = new address[](1);
        actionTokens[0] = USDC;
        TriggerTokenConfig[] memory triggerTokens = new TriggerTokenConfig[](1);
        triggerTokens[0] = TriggerTokenConfig(BASE_SEPOLIA, USDC, USDC, USDC_DECIMALS);
        executor = new AlkawariExecutor(
            IPayable(payable(CALLBACK_PROXY)), address(engine), Environment.Testnet, actionTokens, triggerTokens
        );
        engine.addExecutor(BASE_SEPOLIA, address(executor));
        deal(USDC, owner, 10 * APPROVED);
        vm.recordLogs();
        vm.prank(owner);
        ruleId = executor.createRule(_approvalWatch());
        _relay(vm.getRecordedLogs());
    }

    function test_W28_circleUsdcApproveEmitsAThreeTopicApprovalThatTheEngineForwardsAndOnWatchRecords() public {
        vm.recordLogs();
        vm.prank(owner);
        ICircleUsdc(USDC).approve(spender, APPROVED);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        assertEq(logs.length, 1, "approve emitted more than one log");
        assertEq(logs[0].emitter, USDC);
        assertEq(logs[0].topics.length, 3, "Approval is not LOG3");
        assertEq(uint256(logs[0].topics[0]), APPROVAL_TOPIC0);
        assertEq(address(uint160(uint256(logs[0].topics[1]))), owner);
        assertEq(address(uint160(uint256(logs[0].topics[2]))), spender);
        assertEq(logs[0].data.length, 32, "Approval data is not one word");
        assertEq(abi.decode(logs[0].data, (uint256)), APPROVED);
        vm.recordLogs();
        vm.prank(SYSTEM_ADDRESS);
        engine.react(_toRecord(logs[0]));
        CallbackRequest[] memory sent = _callbackRequests(vm.getRecordedLogs());
        assertEq(sent.length, 1, "engine did not forward the real Approval");
        assertEq(bytes4(sent[0].payload), executor.onWatch.selector);
        _deliverAsProxy(sent[0].payload);
        assertEq(executor.getRule(ruleId).runs, 1);
    }

    function test_W28_circleUsdcTransferFromSpendingAnAllowanceEmitsNoApproval() public {
        vm.prank(owner);
        ICircleUsdc(USDC).approve(spender, APPROVED);
        vm.recordLogs();
        vm.prank(spender);
        ICircleUsdc(USDC).transferFrom(owner, spender, THRESHOLD);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        for (uint256 i; i < logs.length; ++i) {
            assertTrue(uint256(logs[i].topics[0]) != APPROVAL_TOPIC0, "transferFrom emitted an Approval");
        }
        assertEq(logs.length, 1);
    }

    function _deliverAsProxy(bytes memory payload_) private {
        bytes memory args = new bytes(payload_.length - 4);
        for (uint256 i; i < args.length; ++i) {
            args[i] = payload_[i + 4];
        }
        (, uint256 rule, bytes32 key, address counterparty, uint256 value, bytes32 origin) =
            abi.decode(args, (address, uint256, bytes32, address, uint256, bytes32));
        assertEq(counterparty, spender);
        assertEq(value, APPROVED);
        bytes memory withEngine =
            abi.encodeCall(executor.onWatch, (address(engine), rule, key, counterparty, value, origin));
        vm.cool(address(executor));
        vm.prank(CALLBACK_PROXY);
        uint256 before = gasleft();
        (bool ok,) = address(executor).call(withEngine);
        console2.log("onWatch gas used (fork, cold executor):", before - gasleft());
        assertTrue(ok, "onWatch reverted");
    }

    function _relay(Vm.Log[] memory logs_) private {
        vm.startPrank(SYSTEM_ADDRESS);
        for (uint256 i; i < logs_.length; ++i) {
            if (logs_[i].emitter == address(executor)) engine.react(_toRecord(logs_[i]));
        }
        vm.stopPrank();
    }

    function _approvalWatch() private view returns (RuleInput memory input_) {
        input_.triggerKind = TriggerKind.APPROVAL_GIVEN;
        input_.triggerChainId = BASE_SEPOLIA;
        input_.triggerToken = USDC;
        input_.minAmount = THRESHOLD;
        input_.actionKind = ActionKind.NOTIFY;
        input_.expiresAt = uint64(block.timestamp + 30 days);
    }
}
