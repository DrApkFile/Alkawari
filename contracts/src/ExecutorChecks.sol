// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { AlkawariLimits } from "./AlkawariLimits.sol";
import { ActionKind, RuleInput, TriggerKind } from "./AlkawariTypes.sol";
import { ExecutorConfig } from "./ExecutorConfig.sol";

abstract contract ExecutorChecks is ExecutorConfig {
    bytes32 internal constant SCHEDULE_SUBSCRIPTION = keccak256("alkawari.schedule");
    bytes4 internal constant ERC165_ID = 0x01ffc9a7;
    bytes4 internal constant INVALID_INTERFACE_ID = 0xffffffff;
    bytes4 internal constant ERC721_ID = 0x80ac58cd;
    uint256 internal constant ERC165_GAS = 30_000;
    uint256 internal constant ERC165_RETURN_LENGTH = 32;

    function _checkTrigger(RuleInput calldata input_) internal view returns (bytes32) {
        if (_isWatch(input_.triggerKind)) return _checkWatch(input_);
        if (input_.triggerKind == TriggerKind.TOKEN_RECEIVED) {
            if (input_.everySeconds != 0) revert TriggerInvalid();
            if (triggerEquivalent[input_.triggerChainId][input_.triggerToken] == address(0)) revert TokenNotAllowed();
            return keccak256(abi.encode(input_.triggerChainId, input_.triggerToken, msg.sender));
        }
        if (input_.triggerKind == TriggerKind.SCHEDULE) {
            if (input_.triggerChainId != 0 || input_.triggerToken != address(0) || input_.minAmount != 0) {
                revert TriggerInvalid();
            }
            if (input_.everySeconds < minScheduleSeconds) revert ScheduleTooFrequent();
            return SCHEDULE_SUBSCRIPTION;
        }
        revert TriggerInvalid();
    }

    function _isWatch(uint8 triggerKind_) internal pure returns (bool) {
        return triggerKind_ == TriggerKind.APPROVAL_GIVEN || triggerKind_ == TriggerKind.NFT_SENT;
    }

    function _checkWatch(RuleInput calldata input_) private view returns (bytes32) {
        if (input_.actionKind != ActionKind.NOTIFY) revert AlertOnlyTrigger();
        if (input_.triggerChainId != block.chainid) revert WatchCrossChain();
        if (input_.everySeconds != 0) revert TriggerInvalid();
        if (input_.triggerKind == TriggerKind.NFT_SENT) {
            if (input_.minAmount != 0) revert TriggerInvalid();
            _checkNft(input_.triggerToken);
        } else if (tokenUnit[input_.triggerToken] == 0) {
            revert TokenNotAllowed();
        }
        return keccak256(abi.encode(input_.triggerKind, input_.triggerChainId, input_.triggerToken, msg.sender));
    }

    function _checkNft(address nft_) private view {
        if (nft_.code.length == 0) revert NotAnNft(nft_);
        (bool answers165, bool is165) = _supportsInterface(nft_, ERC165_ID);
        (bool answersInvalid, bool claimsInvalid) = _supportsInterface(nft_, INVALID_INTERFACE_ID);
        (bool answers721, bool is721) = _supportsInterface(nft_, ERC721_ID);
        if (!answers165 || !is165 || !answersInvalid || claimsInvalid || !answers721 || !is721) revert NotAnNft(nft_);
    }

    function _supportsInterface(address target_, bytes4 interfaceId_) private view returns (bool answered_, bool yes_) {
        (bool ok, bytes memory returned) =
            target_.staticcall{ gas: ERC165_GAS }(abi.encodeWithSelector(ERC165_ID, interfaceId_));
        if (!ok || returned.length != ERC165_RETURN_LENGTH) return (false, false);
        uint256 word = abi.decode(returned, (uint256));
        if (word > 1) return (false, false);
        return (true, word == 1);
    }

    function _checkAction(RuleInput calldata input_) internal view {
        uint8 kind = input_.actionKind;
        if (kind == ActionKind.NOTIFY) {
            if (
                input_.actionToken != address(0) || input_.recipient != address(0) || input_.amount != 0
                    || input_.percentBps != 0
            ) revert ActionInvalid();
            return;
        }
        if (kind != ActionKind.SEND_PERCENT && kind != ActionKind.SEND_FIXED) revert ActionInvalid();
        if (tokenUnit[input_.actionToken] == 0) revert TokenNotAllowed();
        _checkRecipient(input_.recipient, input_.actionToken);
        if (kind == ActionKind.SEND_PERCENT) {
            _checkPercent(input_);
        } else {
            _checkFixed(input_);
        }
    }

    function _checkRecipient(address recipient_, address token_) private view {
        if (recipient_ == address(0) || recipient_ == address(this) || recipient_ == token_) revert RecipientInvalid();
    }

    function _checkPercent(RuleInput calldata input_) private view {
        if (input_.triggerKind != TriggerKind.TOKEN_RECEIVED) revert IncompatibleBlocks();
        if (triggerEquivalent[input_.triggerChainId][input_.triggerToken] != input_.actionToken) {
            revert IncompatibleBlocks();
        }
        if (input_.amount != 0) revert ActionInvalid();
        if (input_.percentBps == 0 || input_.percentBps > AlkawariLimits.BPS_DENOMINATOR) revert PercentInvalid();
    }

    function _checkFixed(RuleInput calldata input_) private pure {
        if (input_.percentBps != 0) revert ActionInvalid();
        if (input_.amount == 0) revert AmountInvalid();
    }

    function _checkLimits(RuleInput calldata input_) internal view {
        if (input_.expiresAt <= block.timestamp) revert ExpiryInvalid();
        if (input_.triggerKind == TriggerKind.SCHEDULE && input_.expiresAt > block.timestamp + maxScheduleExpirySeconds) {
            revert LimitAboveMax();
        }
        if (input_.actionKind == ActionKind.NOTIFY) {
            if (input_.perRun != 0 || input_.perDay != 0) revert LimitInvalid();
            return;
        }
        if (input_.perRun == 0 || input_.perDay == 0) revert LimitInvalid();
        if (input_.perDay > productMaxPerDayWholeTokens * tokenUnit[input_.actionToken]) revert LimitAboveMax();
        if (input_.perRun > input_.perDay) revert LimitAboveMax();
        if (input_.actionKind == ActionKind.SEND_FIXED && input_.amount > input_.perRun) revert LimitAboveMax();
    }

    function _checkLoop(RuleInput calldata input_) internal view {
        if (input_.actionKind == ActionKind.NOTIFY || input_.triggerKind != TriggerKind.TOKEN_RECEIVED) return;
        if (
            input_.triggerChainId == block.chainid && input_.triggerToken == input_.actionToken
                && input_.recipient == msg.sender
        ) revert LoopRisk();
    }
}
