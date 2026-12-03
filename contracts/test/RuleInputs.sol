// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { ActionKind, RuleInput, TriggerKind } from "../src/AlkawariTypes.sol";

abstract contract RuleInputs {
    uint256 internal constant BASE_SEPOLIA = 84532;
    uint256 internal constant ONE_USDC = 1e6;
    uint64 internal constant THIRTY_DAYS = 30 days;
    uint64 internal constant SEVEN_DAYS = 7 days;
    uint64 internal constant TESTNET_MIN_SCHEDULE = 120;

    address internal triggerTokenOnBase;
    address internal savings;
    address internal actionToken;

    function _percentRule(uint16 bps_) internal view returns (RuleInput memory input_) {
        input_ = _tokenReceivedTrigger();
        input_.actionKind = ActionKind.SEND_PERCENT;
        input_.actionToken = actionToken;
        input_.recipient = savings;
        input_.percentBps = bps_;
        _defaultCaps(input_);
    }

    function _fixedRule(uint256 amount_) internal view returns (RuleInput memory input_) {
        input_ = _tokenReceivedTrigger();
        input_.actionKind = ActionKind.SEND_FIXED;
        input_.actionToken = actionToken;
        input_.recipient = savings;
        input_.amount = amount_;
        _defaultCaps(input_);
    }

    function _scheduleRule(uint64 everySeconds_, uint256 amount_) internal view returns (RuleInput memory input_) {
        input_.triggerKind = TriggerKind.SCHEDULE;
        input_.everySeconds = everySeconds_;
        input_.actionKind = ActionKind.SEND_FIXED;
        input_.actionToken = actionToken;
        input_.recipient = savings;
        input_.amount = amount_;
        _defaultCaps(input_);
        input_.expiresAt = uint64(block.timestamp) + SEVEN_DAYS;
    }

    function _notifyRule() internal view returns (RuleInput memory input_) {
        input_ = _tokenReceivedTrigger();
        input_.actionKind = ActionKind.NOTIFY;
        input_.expiresAt = uint64(block.timestamp) + THIRTY_DAYS;
    }

    function _approvalWatch(uint256 minAmount_) internal view returns (RuleInput memory input_) {
        input_.triggerKind = TriggerKind.APPROVAL_GIVEN;
        input_.triggerChainId = block.chainid;
        input_.triggerToken = actionToken;
        input_.minAmount = minAmount_;
        input_.actionKind = ActionKind.NOTIFY;
        input_.expiresAt = uint64(block.timestamp) + THIRTY_DAYS;
    }

    function _nftWatch(address nft_) internal view returns (RuleInput memory input_) {
        input_.triggerKind = TriggerKind.NFT_SENT;
        input_.triggerChainId = block.chainid;
        input_.triggerToken = nft_;
        input_.actionKind = ActionKind.NOTIFY;
        input_.expiresAt = uint64(block.timestamp) + THIRTY_DAYS;
    }

    function _tokenReceivedTrigger() private view returns (RuleInput memory input_) {
        input_.triggerKind = TriggerKind.TOKEN_RECEIVED;
        input_.triggerChainId = BASE_SEPOLIA;
        input_.triggerToken = triggerTokenOnBase;
        input_.minAmount = ONE_USDC;
    }

    function _defaultCaps(RuleInput memory input_) private view {
        input_.perRun = 100 * ONE_USDC;
        input_.perDay = 200 * ONE_USDC;
        input_.expiresAt = uint64(block.timestamp) + THIRTY_DAYS;
    }
}
