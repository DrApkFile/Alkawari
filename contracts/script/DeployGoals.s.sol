// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {Script, console2} from "forge-std/Script.sol";
import {IPayable} from "@reactive/src/interfaces/IPayable.sol";
import {AlkawariEngine} from "../src/AlkawariEngine.sol";
import {AlkawariGoals} from "../src/AlkawariGoals.sol";
import {Environment} from "../src/AlkawariLimits.sol";
import {TriggerTokenConfig} from "../src/AlkawariTypes.sol";
import {IERC20Minimal} from "../src/IAlkawari.sol";

contract DeployGoals is Script {
    error WrongChain();
    error InvalidDeployment();

    uint256 internal constant LASNA = 5318007;
    uint256 internal constant BASE = 84532;
    uint256 internal constant UNICHAIN = 1301;
    uint8 internal constant USDC_DECIMALS = 6;
    address internal constant BASE_TOKEN = 0x036CbD53842c5426634e7929541eC2318f3dCF7e;
    address internal constant UNI_TOKEN = 0x31d0220469e10c4E71834a79b1f276d740d3768F;
    address internal constant BASE_PROXY = 0x476F44b11F5C942c58f4c8E3d0300E5710743585;
    address internal constant UNI_PROXY = 0x775c9B990ADe401060B78D0e98684eEf8d2466C1;

    /// @notice Deploy a separate goals engine without modifying historical promise deployments.
    function deployEngine(uint256 funding_) external returns (address deployed_) {
        if (block.chainid != LASNA) revert WrongChain();
        vm.startBroadcast();
        deployed_ = address(new AlkawariEngine{value: funding_}(Environment.Testnet));
        vm.stopBroadcast();
        console2.log("Goals engine", deployed_);
    }

    /// @notice Deploy goals with pinned testnet token, proxy and permitted origin pairings.
    function deployExecutor(address engine_, uint256 funding_) external returns (address deployed_) {
        if (block.chainid != BASE && block.chainid != UNICHAIN) revert WrongChain();
        if (engine_ == address(0)) revert InvalidDeployment();
        bool base = block.chainid == BASE;
        address token = base ? BASE_TOKEN : UNI_TOKEN;
        address proxy = base ? BASE_PROXY : UNI_PROXY;
        if (proxy.code.length == 0 || token.code.length == 0 || IERC20Minimal(token).decimals() != USDC_DECIMALS) {
            revert InvalidDeployment();
        }
        address[] memory tokens = new address[](1);
        tokens[0] = token;
        TriggerTokenConfig[] memory pairs = new TriggerTokenConfig[](base ? 1 : 2);
        pairs[0] = TriggerTokenConfig(block.chainid, token, token, USDC_DECIMALS);
        if (!base) pairs[1] = TriggerTokenConfig(BASE, BASE_TOKEN, token, USDC_DECIMALS);
        vm.startBroadcast();
        deployed_ = address(new AlkawariGoals{value: funding_}(IPayable(payable(proxy)), engine_, token, tokens, pairs));
        vm.stopBroadcast();
        console2.log("Goals executor", deployed_);
    }

    /// @notice Authorize both recorded executors on the new goals engine, with no legacy engine edits.
    function configureEngine(address engine_, address base_, address unichain_) external {
        if (block.chainid != LASNA) revert WrongChain();
        if (engine_.code.length == 0 || base_ == address(0) || unichain_ == address(0) || base_ == unichain_) {
            revert InvalidDeployment();
        }
        AlkawariEngine engine = AlkawariEngine(payable(engine_));
        vm.startBroadcast();
        engine.addExecutor(BASE, base_);
        engine.addExecutor(UNICHAIN, unichain_);
        vm.stopBroadcast();
    }
}
