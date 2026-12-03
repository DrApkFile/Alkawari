// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

contract SaysYesToEverything {
    function supportsInterface(bytes4) external pure returns (bool) {
        return true;
    }
}

contract SaysOnlyErc165 {
    function supportsInterface(bytes4 interfaceId_) external pure returns (bool) {
        return interfaceId_ == 0x01ffc9a7;
    }
}

contract BurnsAllGasOnSupportsInterface {
    uint256 public counter;

    function supportsInterface(bytes4) external returns (bool) {
        while (true) {
            counter += 1;
        }
        return true;
    }
}

contract RevertsOnSupportsInterface {
    error Nope();

    function supportsInterface(bytes4) external pure returns (bool) {
        revert Nope();
    }
}

contract AnswersWithTwo {
    function supportsInterface(bytes4 interfaceId_) external pure returns (uint256) {
        return interfaceId_ == 0xffffffff ? 0 : 2;
    }
}

contract AnswersShort {
    fallback() external {
        assembly {
            mstore(0, 1)
            return(31, 1)
        }
    }
}
