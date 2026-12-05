// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

contract GoalTokenMock {
    uint8 public constant decimals = 6;
    address public failRecipient;
    bool public failReads;
    address public reenterTarget;
    bytes public reenterData;
    bool public reentrySucceeded;
    mapping(address => uint256) private _balances;
    mapping(address => mapping(address => uint256)) public allowance;
    event Transfer(address indexed from, address indexed to, uint256 amount);
    event Approval(address indexed owner, address indexed spender, uint256 amount);

    function mint(address to_, uint256 amount_) external {
        _balances[to_] += amount_;
    }

    function balanceOf(address account_) external view returns (uint256) {
        require(!failReads);
        return _balances[account_];
    }

    function setFailRecipient(address recipient_) external {
        failRecipient = recipient_;
    }

    function setFailReads(bool fail_) external {
        failReads = fail_;
    }

    function reenter(address target_, bytes calldata data_) external {
        reenterTarget = target_;
        reenterData = data_;
    }

    function approve(address spender_, uint256 amount_) external returns (bool) {
        allowance[msg.sender][spender_] = amount_;
        emit Approval(msg.sender, spender_, amount_);
        return true;
    }

    function transfer(address to_, uint256 amount_) external returns (bool) {
        _balances[msg.sender] -= amount_;
        _balances[to_] += amount_;
        emit Transfer(msg.sender, to_, amount_);
        return true;
    }

    function transferFrom(address from_, address to_, uint256 amount_) external returns (bool) {
        if (to_ == failRecipient) return false;
        if (reenterTarget != address(0)) (reentrySucceeded,) = reenterTarget.call(reenterData);
        allowance[from_][msg.sender] -= amount_;
        _balances[from_] -= amount_;
        _balances[to_] += amount_;
        emit Transfer(from_, to_, amount_);
        return true;
    }
}
