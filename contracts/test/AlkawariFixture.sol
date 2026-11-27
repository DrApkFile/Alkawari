// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { Test, Vm } from "forge-std/Test.sol";
import { IReactive } from "@reactive/src/interfaces/IReactive.sol";
import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { AlkawariEngine } from "../src/AlkawariEngine.sol";
import { AlkawariExecutor } from "../src/AlkawariExecutor.sol";
import { Environment } from "../src/AlkawariLimits.sol";
import { RuleInput, TriggerTokenConfig } from "../src/AlkawariTypes.sol";
import { MockSystemContract } from "./mocks/MockSystemContract.sol";
import { MockCallbackProxy } from "./mocks/MockCallbackProxy.sol";
import { MockUSDC } from "./mocks/MockUSDC.sol";
import { RuleInputs } from "./RuleInputs.sol";

abstract contract AlkawariFixture is Test, RuleInputs {
    address payable internal constant SYSTEM_ADDRESS = payable(0x8888888888888888888888888888888888888888);
    address internal constant CRON_EMITTER = 0x0000000000000000000000000000000000fffFfF;
    uint256 internal constant CRON100_TOPIC0 = 0xb49937fb8970e19fd46d48f7e3fb00d659deac0347f79cd7cb542f0fc1503c70;
    uint256 internal constant TRANSFER_TOPIC0 = uint256(keccak256("Transfer(address,address,uint256)"));
    uint256 internal constant START_TIME = 1_795_000_000;
    uint256 internal constant OWNER_FUNDS = 10_000e6;
    uint8 internal constant USDC_DECIMALS = 6;
    bytes32 internal constant CALLBACK_REQUESTED_TOPIC0 =
        keccak256("CallbackRequested(uint256,address,address,uint64,bytes)");

    MockSystemContract internal system;
    MockCallbackProxy internal proxy;
    MockUSDC internal usdc;
    AlkawariEngine internal engine;
    AlkawariExecutor internal executor;
    AlkawariExecutor internal secondExecutor;
    address internal owner = makeAddr("owner");

    struct CallbackRequest {
        uint256 chainId;
        address sender;
        address recipient;
        uint64 gasLimit;
        bytes payload;
    }

    function setUp() public virtual {
        vm.warp(START_TIME);
        vm.etch(SYSTEM_ADDRESS, address(new MockSystemContract()).code);
        system = MockSystemContract(SYSTEM_ADDRESS);
        proxy = new MockCallbackProxy();
        usdc = new MockUSDC();
        triggerTokenOnBase = makeAddr("baseSepoliaUsdc");
        savings = makeAddr("savings");
        actionToken = address(usdc);
        engine = new AlkawariEngine(Environment.Testnet);
        executor = _deployExecutor();
        engine.addExecutor(block.chainid, address(executor));
        usdc.mint(owner, OWNER_FUNDS);
        vm.prank(owner);
        usdc.approve(address(executor), type(uint256).max);
    }

    function _deployExecutor() internal returns (AlkawariExecutor) {
        address[] memory actionTokens = new address[](1);
        actionTokens[0] = address(usdc);
        TriggerTokenConfig[] memory triggerTokens = new TriggerTokenConfig[](2);
        triggerTokens[0] = TriggerTokenConfig(BASE_SEPOLIA, triggerTokenOnBase, address(usdc), USDC_DECIMALS);
        triggerTokens[1] = TriggerTokenConfig(block.chainid, address(usdc), address(usdc), USDC_DECIMALS);
        return new AlkawariExecutor(
            IPayable(payable(address(proxy))), address(engine), Environment.Testnet, actionTokens, triggerTokens
        );
    }

    function _create(RuleInput memory input_) internal returns (uint256) {
        return _createOn(executor, input_);
    }

    function _createOn(AlkawariExecutor executor_, RuleInput memory input_) internal returns (uint256) {
        vm.prank(owner);
        return executor_.createRule(input_);
    }

    function _createAs(AlkawariExecutor executor_, address owner_, RuleInput memory input_) internal returns (uint256) {
        vm.prank(owner_);
        return executor_.createRule(input_);
    }

    function _scheduleOwner(uint256 index_) internal returns (address owner_) {
        owner_ = makeAddr(string.concat("scheduleOwner", vm.toString(index_)));
        usdc.mint(owner_, OWNER_FUNDS);
        vm.startPrank(owner_);
        usdc.approve(address(executor), type(uint256).max);
        if (address(secondExecutor) != address(0)) usdc.approve(address(secondExecutor), type(uint256).max);
        vm.stopPrank();
    }

    function _createAndRegisterAs(AlkawariExecutor executor_, address owner_, RuleInput memory input_)
        internal
        returns (uint256 ruleId_)
    {
        vm.recordLogs();
        ruleId_ = _createAs(executor_, owner_, input_);
        _relayExecutorLogs(vm.getRecordedLogs());
    }

    function _addSecondExecutor() internal returns (AlkawariExecutor second_) {
        second_ = _deployExecutor();
        secondExecutor = second_;
        engine.addExecutor(block.chainid, address(second_));
        vm.prank(owner);
        usdc.approve(address(second_), type(uint256).max);
    }

    function _deliver(uint256 ruleId_, uint256 observed_, bytes32 triggerKey_) internal {
        bytes memory payload = abi.encodeCall(executor.onTrigger, (address(0), ruleId_, observed_, triggerKey_));
        assertTrue(proxy.deliver(address(executor), address(engine), 300_000, payload), "callback reverted");
    }

    function _react(IReactive.LogRecord memory log_) internal {
        vm.prank(SYSTEM_ADDRESS);
        engine.react(log_);
    }

    function _toRecord(Vm.Log memory log_) internal view returns (IReactive.LogRecord memory record_) {
        record_.chainId = block.chainid;
        record_.contractAddress = log_.emitter;
        record_.opCode = log_.topics.length;
        if (log_.topics.length > 0) record_.topic0 = uint256(log_.topics[0]);
        if (log_.topics.length > 1) record_.topic1 = uint256(log_.topics[1]);
        if (log_.topics.length > 2) record_.topic2 = uint256(log_.topics[2]);
        if (log_.topics.length > 3) record_.topic3 = uint256(log_.topics[3]);
        record_.data = log_.data;
        record_.blockNumber = block.number;
        record_.txHash = uint256(keccak256(abi.encode("tx", log_.emitter, log_.data, log_.topics)));
    }

    function _createAndRegister(RuleInput memory input_) internal returns (uint256) {
        return _createAndRegisterOn(executor, input_);
    }

    function _createAndRegisterOn(AlkawariExecutor executor_, RuleInput memory input_)
        internal
        returns (uint256 ruleId_)
    {
        vm.recordLogs();
        ruleId_ = _createOn(executor_, input_);
        _relayExecutorLogs(vm.getRecordedLogs());
    }

    function _cancelAndRelay(uint256 ruleId_) internal {
        vm.recordLogs();
        vm.prank(owner);
        executor.cancelRule(ruleId_);
        _relayExecutorLogs(vm.getRecordedLogs());
    }

    function _relayExecutorLogs(Vm.Log[] memory logs_) internal {
        for (uint256 i; i < logs_.length; ++i) {
            if (engine.isExecutor(block.chainid, logs_[i].emitter)) _react(_toRecord(logs_[i]));
        }
    }

    function _transferLog(uint256 chainId_, address token_, address to_, uint256 value_, uint256 txHash_)
        internal
        pure
        returns (IReactive.LogRecord memory record_)
    {
        record_.chainId = chainId_;
        record_.contractAddress = token_;
        record_.topic0 = TRANSFER_TOPIC0;
        record_.topic1 = uint256(uint160(address(0xBEEF)));
        record_.topic2 = uint256(uint160(to_));
        record_.data = abi.encode(value_);
        record_.opCode = 3;
        record_.txHash = txHash_;
        record_.logIndex = 1;
    }

    function _cronLog() internal view returns (IReactive.LogRecord memory record_) {
        record_.chainId = block.chainid;
        record_.contractAddress = CRON_EMITTER;
        record_.topic0 = CRON100_TOPIC0;
        record_.topic1 = block.number;
        record_.opCode = 2;
    }

    function _callbackRequests(Vm.Log[] memory logs_) internal pure returns (CallbackRequest[] memory out_) {
        uint256 count;
        for (uint256 i; i < logs_.length; ++i) {
            if (logs_[i].topics.length > 0 && logs_[i].topics[0] == CALLBACK_REQUESTED_TOPIC0) ++count;
        }
        out_ = new CallbackRequest[](count);
        uint256 j;
        for (uint256 i; i < logs_.length; ++i) {
            if (logs_[i].topics.length == 0 || logs_[i].topics[0] != CALLBACK_REQUESTED_TOPIC0) continue;
            (uint64 gasLimit, bytes memory payload) = abi.decode(logs_[i].data, (uint64, bytes));
            out_[j++] = CallbackRequest({
                chainId: uint256(logs_[i].topics[1]),
                sender: address(uint160(uint256(logs_[i].topics[2]))),
                recipient: address(uint160(uint256(logs_[i].topics[3]))),
                gasLimit: gasLimit,
                payload: payload
            });
        }
    }

    function _reactCountingCallbacks(IReactive.LogRecord memory log_) internal returns (CallbackRequest[] memory) {
        vm.recordLogs();
        _react(log_);
        return _callbackRequests(vm.getRecordedLogs());
    }
}
