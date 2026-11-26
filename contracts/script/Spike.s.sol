// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { Script, console2 } from "forge-std/Script.sol";
import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { SpikeOrigin } from "../spike/SpikeOrigin.sol";
import { SpikeReactive } from "../spike/SpikeReactive.sol";
import { SpikeCallback } from "../spike/SpikeCallback.sol";

/// @notice Day-1 reality spikes. Each function is one step on one chain; run with --sig.
contract Spike is Script {
    function deployOrigin() external returns (address origin) {
        vm.startBroadcast();
        origin = address(new SpikeOrigin());
        vm.stopBroadcast();
        console2.log("SpikeOrigin", origin);
    }

    function deployReactive(uint256 originChainId, address origin, uint256 fundWei) external returns (address reactive) {
        vm.startBroadcast();
        reactive = address(new SpikeReactive{ value: fundWei }(originChainId, origin));
        vm.stopBroadcast();
        console2.log("SpikeReactive", reactive);
    }

    function deployCallback(address proxy, address reactive, uint256 fundWei) external returns (address callback) {
        vm.startBroadcast();
        callback = address(new SpikeCallback{ value: fundWei }(IPayable(payable(proxy)), reactive));
        vm.stopBroadcast();
        console2.log("SpikeCallback", callback);
    }

    function setDestination(address reactive, uint256 chainId, address destination) external {
        vm.startBroadcast();
        SpikeReactive(payable(reactive)).setDestination(chainId, destination);
        vm.stopBroadcast();
    }

    function ping(address origin) external {
        vm.startBroadcast();
        SpikeOrigin(origin).ping();
        vm.stopBroadcast();
        console2.log("ping sent, counter now", SpikeOrigin(origin).nextPing());
    }

    function arm(address origin, uint256 armId, uint256 targetChainId, address target) external {
        vm.startBroadcast();
        SpikeOrigin(origin).arm(armId, targetChainId, target);
        vm.stopBroadcast();
    }

    function disarm(address reactive, uint256 targetChainId, address target) external {
        vm.startBroadcast();
        SpikeReactive(payable(reactive)).disarm(targetChainId, target);
        vm.stopBroadcast();
    }

    function subscribeCron(address reactive, uint256 topic0) external {
        vm.startBroadcast();
        SpikeReactive(payable(reactive)).subscribeCron(topic0);
        vm.stopBroadcast();
    }

    function unsubscribeCron(address reactive) external {
        vm.startBroadcast();
        SpikeReactive(payable(reactive)).unsubscribeCron();
        vm.stopBroadcast();
    }

    function setMode(address callback, uint8 mode) external {
        vm.startBroadcast();
        SpikeCallback(payable(callback)).setMode(SpikeCallback.Mode(mode));
        vm.stopBroadcast();
    }
}
