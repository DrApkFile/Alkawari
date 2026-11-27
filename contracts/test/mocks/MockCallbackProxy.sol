// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

contract MockCallbackProxy {
    uint256 internal constant FIRST_ARGUMENT_OFFSET = 36;

    function deliver(address recipient_, address reactive_, uint64 gasLimit_, bytes memory payload_)
        external
        returns (bool ok_)
    {
        assembly {
            mstore(add(payload_, FIRST_ARGUMENT_OFFSET), reactive_)
        }
        (ok_,) = recipient_.call{ gas: gasLimit_ }(payload_);
    }

    function debt(address) external pure returns (uint256) {
        return 0;
    }

    receive() external payable {}
}
