// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { Script, console2 } from "forge-std/Script.sol";
import { ActionKind, RuleInput, TriggerKind } from "../src/AlkawariTypes.sol";
import { DemoNFT } from "../src/demo/DemoNFT.sol";

abstract contract DeployWatches is Script {
    error NotBaseSepolia(uint256 actual);

    uint256 internal constant DEMO_NFT_CHAIN = 84532;
    uint64 internal constant WATCH_EXPIRY = 7 days;
    uint256 internal constant DEMO_FIRST_TOKEN = 1;
    uint256 internal constant DEMO_SECOND_TOKEN = 2;

    /// @notice Base Sepolia: deploy the DEMO ERC-721 (testnet only) and mint tokens 1 and 2 to the broadcasting account.
    function deployDemoNft() external returns (address nft) {
        if (block.chainid != DEMO_NFT_CHAIN) revert NotBaseSepolia(block.chainid);
        vm.startBroadcast();
        (, address broadcaster,) = vm.readCallers();
        DemoNFT demo = new DemoNFT();
        demo.mint(broadcaster, DEMO_FIRST_TOKEN);
        demo.mint(broadcaster, DEMO_SECOND_TOKEN);
        vm.stopBroadcast();
        nft = address(demo);
        console2.log("DemoNFT (DEMO, testnet only)", nft);
    }

    /// @notice Base or Unichain Sepolia: alert when the sender approves anyone for at least minAmount of usdc, 7 days.
    function createApprovalWatchRule(address executor, address usdc, uint256 minAmount) external returns (uint256 ruleId) {
        RuleInput memory input = _watch(TriggerKind.APPROVAL_GIVEN, usdc);
        input.minAmount = minAmount;
        ruleId = _create(executor, input);
    }

    /// @notice Base or Unichain Sepolia: alert when an NFT of nft leaves the sender's wallet, 7 days.
    function createNftWatchRule(address executor, address nft) external returns (uint256 ruleId) {
        ruleId = _create(executor, _watch(TriggerKind.NFT_SENT, nft));
    }

    function _create(address executor_, RuleInput memory input_) internal virtual returns (uint256);

    function _watch(uint8 kind_, address contract_) private view returns (RuleInput memory input_) {
        input_.triggerKind = kind_;
        input_.triggerChainId = block.chainid;
        input_.triggerToken = contract_;
        input_.actionKind = ActionKind.NOTIFY;
        input_.expiresAt = uint64(block.timestamp) + WATCH_EXPIRY;
    }
}
