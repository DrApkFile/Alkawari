// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { RuleView } from "../../src/AlkawariTypes.sol";

interface IExecutorState {
    function getRule(uint256 ruleId_) external view returns (RuleView memory);
    function usedTriggerKey(uint256 ruleId_, bytes32 triggerKey_) external view returns (bool);
}

struct ProbeReading {
    bool taken;
    uint32 runs;
    uint256 spentInDay;
    bool triggerKeyUsed;
}

contract MockUSDC {
    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    uint8 public constant decimals = 6;
    bool public failTransfers;
    bool public revertTransfersSilently;
    mapping(address account => uint256) public balanceOf;
    mapping(address owner => mapping(address spender => uint256)) public allowance;

    IExecutorState internal _probeExecutor;
    uint256 internal _probeRuleId;
    bytes32 internal _probeKey;
    ProbeReading internal _reading;

    function setFailTransfers(bool fail_) external {
        failTransfers = fail_;
    }

    function setRevertTransfersSilently(bool revert_) external {
        revertTransfersSilently = revert_;
    }

    function probeDuringTransferFrom(IExecutorState executor_, uint256 ruleId_, bytes32 triggerKey_) external {
        _probeExecutor = executor_;
        _probeRuleId = ruleId_;
        _probeKey = triggerKey_;
        delete _reading;
    }

    function reading() external view returns (ProbeReading memory) {
        return _reading;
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
        _takeReading();
        if (failTransfers) return false;
        if (revertTransfersSilently) revert();
        allowance[from_][msg.sender] -= amount_;
        return _move(from_, to_, amount_);
    }

    function _takeReading() private {
        if (address(_probeExecutor) == address(0)) return;
        RuleView memory rule = _probeExecutor.getRule(_probeRuleId);
        _reading = ProbeReading(true, rule.runs, rule.spentInDay, _probeExecutor.usedTriggerKey(_probeRuleId, _probeKey));
    }

    function _move(address from_, address to_, uint256 amount_) private returns (bool) {
        balanceOf[from_] -= amount_;
        balanceOf[to_] += amount_;
        emit Transfer(from_, to_, amount_);
        return true;
    }
}
