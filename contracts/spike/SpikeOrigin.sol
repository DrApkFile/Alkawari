// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

/// @notice Spike S1/S3 origin: emits the events the spike reactive contract watches.
contract SpikeOrigin {
    event Ping(uint256 indexed n);
    event Arm(uint256 indexed armId, uint256 targetChainId, address target);

    uint256 public nextPing;

    /// @notice Emit a Ping with an increasing counter.
    function ping() external {
        nextPing += 1;
        emit Ping(nextPing);
    }

    /// @notice Ask the reactive contract to subscribe at runtime to Ping on another chain/contract.
    function arm(uint256 armId, uint256 targetChainId, address target) external {
        emit Arm(armId, targetChainId, target);
    }
}
