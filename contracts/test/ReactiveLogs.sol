// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { Test, Vm } from "forge-std/Test.sol";
import { IReactive } from "@reactive/src/interfaces/IReactive.sol";

abstract contract ReactiveLogs is Test {
    address internal constant CRON_EMITTER = 0x0000000000000000000000000000000000fffFfF;
    uint256 internal constant CRON100_TOPIC0 = 0xb49937fb8970e19fd46d48f7e3fb00d659deac0347f79cd7cb542f0fc1503c70;
    uint256 internal constant TRANSFER_TOPIC0 = uint256(keccak256("Transfer(address,address,uint256)"));
    uint256 internal constant APPROVAL_TOPIC0 = uint256(keccak256("Approval(address,address,uint256)"));
    uint256 internal constant ERC721_TOKEN_ID = 42;
    bytes32 internal constant CALLBACK_REQUESTED_TOPIC0 =
        keccak256("CallbackRequested(uint256,address,address,uint64,bytes)");

    struct CallbackRequest {
        uint256 chainId;
        address sender;
        address recipient;
        uint64 gasLimit;
        bytes payload;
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

    function _approvalLog(address token_, address owner_, address spender_, uint256 value_, uint256 txHash_)
        internal
        view
        returns (IReactive.LogRecord memory record_)
    {
        record_.chainId = block.chainid;
        record_.contractAddress = token_;
        record_.topic0 = APPROVAL_TOPIC0;
        record_.topic1 = uint256(uint160(owner_));
        record_.topic2 = uint256(uint160(spender_));
        record_.data = abi.encode(value_);
        record_.opCode = 3;
        record_.txHash = txHash_;
        record_.logIndex = 2;
    }

    function _erc721Log(uint256 topic0_, address token_, address from_, address to_, uint256 txHash_)
        internal
        view
        returns (IReactive.LogRecord memory record_)
    {
        record_.chainId = block.chainid;
        record_.contractAddress = token_;
        record_.topic0 = topic0_;
        record_.topic1 = uint256(uint160(from_));
        record_.topic2 = uint256(uint160(to_));
        record_.topic3 = ERC721_TOKEN_ID;
        record_.opCode = 4;
        record_.txHash = txHash_;
        record_.logIndex = 3;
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

    function _decodePayload(bytes memory payload_) internal pure returns (address, uint256, uint256, bytes32) {
        bytes memory args = new bytes(payload_.length - 4);
        for (uint256 i; i < args.length; ++i) {
            args[i] = payload_[i + 4];
        }
        return abi.decode(args, (address, uint256, uint256, bytes32));
    }
}
