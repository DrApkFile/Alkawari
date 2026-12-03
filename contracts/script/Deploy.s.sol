// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { console2 } from "forge-std/Script.sol";
import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { AlkawariEngine } from "../src/AlkawariEngine.sol";
import { AlkawariExecutor } from "../src/AlkawariExecutor.sol";
import { AlkawariLimits, Environment } from "../src/AlkawariLimits.sol";
import { ActionKind, RuleInput, TriggerKind, TriggerTokenConfig } from "../src/AlkawariTypes.sol";
import { IERC20Minimal } from "../src/IAlkawari.sol";
import { DeployWatches } from "./DeployWatches.sol";

contract Deploy is DeployWatches {
    error WrongChain(uint256 expected, uint256 actual);
    error ProxyNotPinned(address given, address pinned);
    error NoCode(address target);
    error UnexpectedDecimals(uint8 actual, uint8 expected);
    error TokenNotPinned(address given, address pinned);
    error CrossChainTriggerMissing(address executor);

    uint256 internal constant LASNA = 5318007;
    uint256 internal constant BASE_SEPOLIA = 84532;
    address internal constant BASE_SEPOLIA_CALLBACK_PROXY = 0x476F44b11F5C942c58f4c8E3d0300E5710743585;
    address internal constant BASE_SEPOLIA_USDC = 0x036CbD53842c5426634e7929541eC2318f3dCF7e;
    uint256 internal constant UNICHAIN_SEPOLIA = 1301;
    address internal constant UNICHAIN_SEPOLIA_CALLBACK_PROXY = 0x775c9B990ADe401060B78D0e98684eEf8d2466C1;
    address internal constant UNICHAIN_SEPOLIA_USDC = 0x31d0220469e10c4E71834a79b1f276d740d3768F;
    uint8 internal constant USDC_DECIMALS = 6;
    uint64 internal constant NOTIFY_EXPIRY = 7 days;
    uint64 internal constant SEND_FIXED_EXPIRY = uint64(AlkawariLimits.TESTNET_DEFAULT_EXPIRY_DAYS * 1 days);

    modifier onChain(uint256 chainId_) {
        if (block.chainid != chainId_) revert WrongChain(chainId_, block.chainid);
        _;
    }

    /// @notice Lasna: deploy the testnet engine, funded with fundWei lREACT.
    function deployEngine(uint256 fundWei) external onChain(LASNA) returns (address engine) {
        vm.startBroadcast();
        engine = address(new AlkawariEngine{ value: fundWei }(Environment.Testnet));
        vm.stopBroadcast();
        console2.log("AlkawariEngine", engine);
        console2.log("deploy block", block.number);
    }

    /// @notice Base Sepolia or Unichain Sepolia: deploy an executor trusting engine, with usdc as action token.
    /// @dev baseUsdcDecimals is Base Sepolia USDC's decimals() as read on Base Sepolia. On Unichain Sepolia the
    /// executor also accepts Base Sepolia USDC as a trigger token paired with Unichain USDC (D11).
    function deployExecutor(address proxy, address engine, address usdc, uint8 baseUsdcDecimals, uint256 fundWei)
        external
        returns (address executor)
    {
        address pinnedProxy = _pinnedProxy();
        if (proxy != pinnedProxy) revert ProxyNotPinned(proxy, pinnedProxy);
        if (block.chainid == UNICHAIN_SEPOLIA && usdc != UNICHAIN_SEPOLIA_USDC) {
            revert TokenNotPinned(usdc, UNICHAIN_SEPOLIA_USDC);
        }
        if (proxy.code.length == 0) revert NoCode(proxy);
        if (usdc.code.length == 0) revert NoCode(usdc);
        uint8 decimals = IERC20Minimal(usdc).decimals();
        if (decimals != USDC_DECIMALS) revert UnexpectedDecimals(decimals, USDC_DECIMALS);
        if (baseUsdcDecimals != USDC_DECIMALS) revert UnexpectedDecimals(baseUsdcDecimals, USDC_DECIMALS);
        address[] memory actionTokens = new address[](1);
        actionTokens[0] = usdc;
        TriggerTokenConfig[] memory triggerTokens = _triggerTokens(usdc, decimals, baseUsdcDecimals);
        vm.startBroadcast();
        executor = address(
            new AlkawariExecutor{ value: fundWei }(
                IPayable(payable(proxy)), engine, Environment.Testnet, actionTokens, triggerTokens
            )
        );
        vm.stopBroadcast();
        console2.log("AlkawariExecutor", executor);
        console2.log("deploy block", block.number);
    }

    /// @notice Lasna: trust an executor and subscribe the engine to its rule events.
    function addExecutor(address engine, uint256 chainId, address executor) external onChain(LASNA) {
        vm.startBroadcast();
        AlkawariEngine(payable(engine)).addExecutor(chainId, executor);
        vm.stopBroadcast();
        console2.log("executor added", executor);
    }

    /// @notice Base Sepolia: T1 token_received (USDC to the sender, >= minAmount) + A3 notify, expiring in 7 days.
    function createNotifyRule(address executor, address usdc, uint256 minAmount)
        external
        onChain(BASE_SEPOLIA)
        returns (uint256 ruleId)
    {
        RuleInput memory input = _tokenReceived(usdc, minAmount);
        input.actionKind = ActionKind.NOTIFY;
        input.expiresAt = uint64(block.timestamp) + NOTIFY_EXPIRY;
        ruleId = _create(executor, input);
    }

    /// @notice Base Sepolia: T1 token_received (any USDC to the sender) + A2 send_fixed. Approve the executor separately.
    function createSendFixedRule(
        address executor,
        address usdc,
        address recipient,
        uint256 amount,
        uint256 perRun,
        uint256 perDay
    ) external onChain(BASE_SEPOLIA) returns (uint256 ruleId) {
        RuleInput memory input = _tokenReceived(usdc, 0);
        input.actionKind = ActionKind.SEND_FIXED;
        input.actionToken = usdc;
        input.recipient = recipient;
        input.amount = amount;
        input.perRun = perRun;
        input.perDay = perDay;
        input.expiresAt = uint64(block.timestamp) + SEND_FIXED_EXPIRY;
        ruleId = _create(executor, input);
    }

    /// @notice Unichain Sepolia: T1 token_received (any Base Sepolia USDC to the sender) + A2 send_fixed of Unichain USDC.
    function createCrossChainSendFixedRule(
        address executor,
        address recipient,
        uint256 amount,
        uint256 perRun,
        uint256 perDay
    ) external onChain(UNICHAIN_SEPOLIA) returns (uint256 ruleId) {
        address paired = AlkawariExecutor(payable(executor)).triggerEquivalent(BASE_SEPOLIA, BASE_SEPOLIA_USDC);
        if (paired != UNICHAIN_SEPOLIA_USDC) revert CrossChainTriggerMissing(executor);
        RuleInput memory input =
            crossChainSendFixedInput(recipient, amount, perRun, perDay, uint64(block.timestamp) + SEND_FIXED_EXPIRY);
        ruleId = _create(executor, input);
    }

    function crossChainSendFixedInput(
        address recipient,
        uint256 amount,
        uint256 perRun,
        uint256 perDay,
        uint64 expiresAt
    ) public pure returns (RuleInput memory input) {
        input = _tokenReceived(BASE_SEPOLIA_USDC, 0);
        input.actionKind = ActionKind.SEND_FIXED;
        input.actionToken = UNICHAIN_SEPOLIA_USDC;
        input.recipient = recipient;
        input.amount = amount;
        input.perRun = perRun;
        input.perDay = perDay;
        input.expiresAt = expiresAt;
    }

    function _pinnedProxy() private view returns (address) {
        if (block.chainid == BASE_SEPOLIA) return BASE_SEPOLIA_CALLBACK_PROXY;
        if (block.chainid == UNICHAIN_SEPOLIA) return UNICHAIN_SEPOLIA_CALLBACK_PROXY;
        revert WrongChain(BASE_SEPOLIA, block.chainid);
    }

    function _triggerTokens(address usdc_, uint8 decimals_, uint8 baseUsdcDecimals_)
        private
        view
        returns (TriggerTokenConfig[] memory triggers_)
    {
        if (block.chainid == BASE_SEPOLIA) {
            triggers_ = new TriggerTokenConfig[](1);
            triggers_[0] = TriggerTokenConfig(BASE_SEPOLIA, usdc_, usdc_, decimals_);
            return triggers_;
        }
        triggers_ = new TriggerTokenConfig[](2);
        triggers_[0] = TriggerTokenConfig(UNICHAIN_SEPOLIA, usdc_, usdc_, decimals_);
        triggers_[1] = TriggerTokenConfig(BASE_SEPOLIA, BASE_SEPOLIA_USDC, usdc_, baseUsdcDecimals_);
    }

    function _tokenReceived(address usdc_, uint256 minAmount_) private pure returns (RuleInput memory input_) {
        input_.triggerKind = TriggerKind.TOKEN_RECEIVED;
        input_.triggerChainId = BASE_SEPOLIA;
        input_.triggerToken = usdc_;
        input_.minAmount = minAmount_;
    }

    function _create(address executor_, RuleInput memory input_) internal override returns (uint256 ruleId_) {
        vm.startBroadcast();
        ruleId_ = AlkawariExecutor(payable(executor_)).createRule(input_);
        vm.stopBroadcast();
        console2.log("ruleId", ruleId_);
        console2.log("expiresAt", input_.expiresAt);
    }
}
