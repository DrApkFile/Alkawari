// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { ISystemContract } from "@reactive/src/interfaces/ISystemContract.sol";

contract MockSystemContract {
    event Subscribed(address indexed subscriber, bytes32 indexed subscriptionId);
    event Unsubscribed(address indexed subscriber, bytes32 indexed subscriptionId);
    event CallbackRequested(
        uint256 indexed chainId, address indexed sender, address indexed recipient, uint64 gasLimit, bytes payload
    );

    mapping(bytes32 subscriptionId => bool active) public isSubscribed;
    uint256 public activeSubscriptions;

    function subscriptionId(
        address subscriber_,
        uint256 chainId_,
        address contract_,
        uint256 topic0_,
        uint256 topic1_,
        uint256 topic2_,
        uint256 topic3_
    ) public pure returns (bytes32) {
        return keccak256(abi.encode(subscriber_, chainId_, contract_, topic0_, topic1_, topic2_, topic3_));
    }

    function subscribe(
        uint256 chainId_,
        address contract_,
        uint256 topic0_,
        uint256 topic1_,
        uint256 topic2_,
        uint256 topic3_
    ) external {
        bytes32 id = subscriptionId(msg.sender, chainId_, contract_, topic0_, topic1_, topic2_, topic3_);
        if (!isSubscribed[id]) {
            isSubscribed[id] = true;
            activeSubscriptions += 1;
        }
        emit Subscribed(msg.sender, id);
    }

    function unsubscribe(
        uint256 chainId_,
        address contract_,
        uint256 topic0_,
        uint256 topic1_,
        uint256 topic2_,
        uint256 topic3_
    ) external {
        bytes32 id = subscriptionId(msg.sender, chainId_, contract_, topic0_, topic1_, topic2_, topic3_);
        if (isSubscribed[id]) {
            isSubscribed[id] = false;
            activeSubscriptions -= 1;
        }
        emit Unsubscribed(msg.sender, id);
    }

    function requestCallbackV_1_0(ISystemContract.CallbackConfiguration_V_1_0 calldata config_) external {
        emit CallbackRequested(config_.chainId, msg.sender, config_.recipient, config_.gasLimit, config_.payload);
    }

    function debt(address) external pure returns (uint256) {
        return 0;
    }

    receive() external payable {}
}
