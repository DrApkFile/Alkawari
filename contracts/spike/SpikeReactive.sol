// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { AbstractReactive } from "@reactive/src/base/AbstractReactive.sol";
import { ISystemContract } from "@reactive/src/interfaces/ISystemContract.sol";

/// @notice Spikes S1 (loop), S3 (subscribe inside react), S4 (CRON), S7 (unsubscribe).
contract SpikeReactive is AbstractReactive {
    error NotOwner();

    event PingSeen(uint256 originChainId, address origin, uint256 n, uint256 txHash);
    event Armed(uint256 armId, uint256 targetChainId, address target);
    event Disarmed(uint256 targetChainId, address target);
    event CronSeen(uint256 blockNumber, uint256 timestamp);

    address internal constant CRON_EMITTER = 0x0000000000000000000000000000000000fffFfF;
    uint256 internal constant PING_TOPIC0 = uint256(keccak256("Ping(uint256)"));
    uint256 internal constant ARM_TOPIC0 = uint256(keccak256("Arm(uint256,uint256,address)"));
    uint64 internal constant CALLBACK_GAS_LIMIT = 300_000;

    address public immutable owner;
    uint256 public immutable originChainId;
    address public immutable origin;
    uint256 public destinationChainId;
    address public destination;
    uint256 public cronTopic0;

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(uint256 originChainId_, address origin_) payable {
        owner = msg.sender;
        originChainId = originChainId_;
        origin = origin_;
        SYSTEM.subscribe(originChainId_, origin_, PING_TOPIC0, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
        SYSTEM.subscribe(originChainId_, origin_, ARM_TOPIC0, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
    }

    /// @notice Set where Ping callbacks go (deploy the callback contract after this one).
    function setDestination(uint256 chainId_, address destination_) external onlyOwner {
        destinationChainId = chainId_;
        destination = destination_;
    }

    /// @notice S4: subscribe to a CRON topic emitted by the legacy system address.
    function subscribeCron(uint256 topic0_) external onlyOwner {
        cronTopic0 = topic0_;
        SYSTEM.subscribe(block.chainid, CRON_EMITTER, topic0_, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
    }

    /// @notice S4/S7: stop CRON billing.
    function unsubscribeCron() external onlyOwner {
        SYSTEM.unsubscribe(block.chainid, CRON_EMITTER, cronTopic0, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
        cronTopic0 = 0;
    }

    /// @notice S7: remove a runtime Ping subscription created by an Arm event.
    function disarm(uint256 targetChainId_, address target_) external onlyOwner {
        SYSTEM.unsubscribe(targetChainId_, target_, PING_TOPIC0, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
        emit Disarmed(targetChainId_, target_);
    }

    /// @notice Allows topping up debt from this contract's own balance.
    function coverDebt() external {
        _coverDebt();
    }

    function react(LogRecord calldata log_) external onlySystem {
        if (log_.contractAddress == CRON_EMITTER && log_.topic0 == cronTopic0) {
            emit CronSeen(block.number, block.timestamp);
            return;
        }
        if (log_.topic0 == ARM_TOPIC0 && log_.opCode == 2 && log_.data.length == 64) {
            (uint256 targetChainId, address target) = abi.decode(log_.data, (uint256, address));
            SYSTEM.subscribe(targetChainId, target, PING_TOPIC0, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
            emit Armed(log_.topic1, targetChainId, target);
            return;
        }
        if (log_.topic0 == PING_TOPIC0 && log_.opCode == 2 && destination != address(0)) {
            emit PingSeen(log_.chainId, log_.contractAddress, log_.topic1, log_.txHash);
            bytes32 triggerKey = keccak256(abi.encode(log_.chainId, log_.txHash, log_.logIndex));
            bytes memory payload = abi.encodeWithSignature(
                "onPing(address,uint256,bytes32)", address(0), log_.topic1, triggerKey
            );
            SYSTEM.requestCallbackV_1_0(ISystemContract.CallbackConfiguration_V_1_0({
                chainId: destinationChainId,
                recipient: destination,
                gasLimit: CALLBACK_GAS_LIMIT,
                payload: payload
            }));
        }
    }
}
