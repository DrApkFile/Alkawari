// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { AbstractCallback } from "@reactive/src/base/AbstractCallback.sol";
import { IPayable } from "@reactive/src/interfaces/IPayable.sol";

/// @notice Spikes S1/S2 (delivery + auth) and S5 (billing of refuse vs revert).
contract SpikeCallback is AbstractCallback {
    enum Mode { Accept, RefuseAndReturn, Revert }

    error NotOwner();
    error SpikeRevert(uint256 n);

    event Pinged(uint256 indexed n, bytes32 indexed triggerKey, uint256 timestamp);
    event Refused(uint256 indexed n, bytes32 indexed triggerKey, uint256 timestamp);

    address public immutable owner;
    Mode public mode;
    uint256 public lastN;

    constructor(IPayable callbackProxy_, address reactive_) payable AbstractCallback(callbackProxy_, reactive_) {
        owner = msg.sender;
    }

    /// @notice Switch behaviour for spike S5.
    function setMode(Mode mode_) external {
        if (msg.sender != owner) revert NotOwner();
        mode = mode_;
    }

    /// @notice Allows topping up debt from this contract's own balance.
    function coverDebt() external {
        _coverDebt();
    }

    /// @notice Callback target; the proxy injects the reactive contract address as the first argument.
    function onPing(address reactive_, uint256 n, bytes32 triggerKey)
        external
        onlyServiceProvider
        onlyCallbackSender(reactive_)
    {
        if (mode == Mode.Revert) revert SpikeRevert(n);
        if (mode == Mode.RefuseAndReturn) {
            emit Refused(n, triggerKey, block.timestamp);
            return;
        }
        lastN = n;
        emit Pinged(n, triggerKey, block.timestamp);
    }
}
