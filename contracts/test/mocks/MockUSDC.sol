// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

contract MockUSDC {
    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    uint8 public constant decimals = 6;
    bool public failTransfers;
    mapping(address account => uint256) public balanceOf;
    mapping(address owner => mapping(address spender => uint256)) public allowance;

    function setFailTransfers(bool fail_) external {
        failTransfers = fail_;
    }

    function mint(address to_, uint256 amount_) external {
        balanceOf[to_] += amount_;
        emit Transfer(address(0), to_, amount_);
    }

    function approve(address spender_, uint256 amount_) external returns (bool) {
        allowance[msg.sender][spender_] = amount_;
        emit Approval(msg.sender, spender_, amount_);
        return true;
    }

    function transfer(address to_, uint256 amount_) external returns (bool) {
        return _move(msg.sender, to_, amount_);
    }

    function transferFrom(address from_, address to_, uint256 amount_) external returns (bool) {
        if (failTransfers) return false;
        allowance[from_][msg.sender] -= amount_;
        return _move(from_, to_, amount_);
    }

    function _move(address from_, address to_, uint256 amount_) private returns (bool) {
        balanceOf[from_] -= amount_;
        balanceOf[to_] += amount_;
        emit Transfer(from_, to_, amount_);
        return true;
    }
}
