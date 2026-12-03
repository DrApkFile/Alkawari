// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { AlkawariLimits, Environment } from "./AlkawariLimits.sol";
import { ActionKind, RefusalReason, Rule, TriggerTokenConfig } from "./AlkawariTypes.sol";
import { IERC20Minimal } from "./IAlkawari.sol";
import { ExecutorConfig } from "./ExecutorConfig.sol";
import { ExecutorRuleBook } from "./ExecutorRuleBook.sol";

contract AlkawariExecutor is ExecutorRuleBook {
    struct SpendSnapshot {
        uint32 runs;
        uint64 dayIndex;
        uint256 spentInDay;
    }

    mapping(uint256 ruleId => mapping(bytes32 triggerKey => bool used)) public usedTriggerKey;

    constructor(
        IPayable callbackProxy_,
        address engine_,
        Environment env_,
        address[] memory actionTokens_,
        TriggerTokenConfig[] memory triggerTokens_
    ) payable ExecutorConfig(callbackProxy_, engine_, env_, actionTokens_, triggerTokens_) {}

    /// @notice Pay outstanding callback debt from this contract's balance.
    function coverDebt() external {
        _coverDebt();
    }

    /// @notice Engine callback. Re-checks the rule and its caps; expected refusals emit RuleRefused and return.
    function onTrigger(address reactive_, uint256 ruleId_, uint256 observedAmount_, bytes32 triggerKey_)
        external
        onlyServiceProvider
        onlyCallbackSender(reactive_)
    {
        uint8 reason = _admit(ruleId_, triggerKey_);
        if (reason == RefusalReason.NONE) reason = _act(ruleId_, observedAmount_, triggerKey_);
        if (reason != RefusalReason.NONE) emit RuleRefused(ruleId_, triggerKey_, reason);
    }

    /// @notice Engine callback for watch rules. Records the alert; never moves tokens. Refusals emit RuleRefused.
    function onWatch(
        address reactive_,
        uint256 ruleId_,
        bytes32 triggerKey_,
        address counterparty_,
        uint256 value_,
        bytes32 originTx_
    ) external onlyServiceProvider onlyCallbackSender(reactive_) {
        uint8 reason = _admit(ruleId_, triggerKey_);
        if (reason == RefusalReason.NONE && !_isWatch(_rules[ruleId_].triggerKind)) reason = RefusalReason.WRONG_ENTRY;
        if (reason != RefusalReason.NONE) {
            emit RuleRefused(ruleId_, triggerKey_, reason);
            return;
        }
        _rules[ruleId_].runs += 1;
        emit Watched(ruleId_, triggerKey_, counterparty_, value_, originTx_);
    }

    function _admit(uint256 ruleId_, bytes32 triggerKey_) private returns (uint8) {
        Rule storage rule = _rules[ruleId_];
        if (rule.owner == address(0)) return RefusalReason.RULE_NOT_FOUND;
        if (rule.cancelled) return RefusalReason.RULE_CANCELLED;
        if (rule.paused) return RefusalReason.RULE_PAUSED;
        if (block.timestamp >= rule.expiresAt) return RefusalReason.RULE_EXPIRED;
        if (usedTriggerKey[ruleId_][triggerKey_]) return RefusalReason.REPLAYED_TRIGGER;
        usedTriggerKey[ruleId_][triggerKey_] = true;
        if (rule.maxRuns != 0 && rule.runs >= rule.maxRuns) return RefusalReason.RUN_LIMIT;
        return RefusalReason.NONE;
    }

    function _act(uint256 ruleId_, uint256 observedAmount_, bytes32 triggerKey_) private returns (uint8) {
        Rule storage rule = _rules[ruleId_];
        if (rule.actionKind == ActionKind.NOTIFY) {
            rule.runs += 1;
            emit Alert(ruleId_, triggerKey_, observedAmount_);
            return RefusalReason.NONE;
        }
        uint256 amount = rule.actionKind == ActionKind.SEND_PERCENT
            ? _percentOf(observedAmount_, rule.percentBps)
            : rule.amount;
        if (amount == 0) return RefusalReason.AMOUNT_ZERO;
        if (amount > rule.perRun) return RefusalReason.PER_RUN_CAP;
        uint64 today = uint64(block.timestamp / 1 days);
        uint256 spent = rule.dayIndex == today ? rule.spentInDay : 0;
        if (spent + amount > rule.perDay) return RefusalReason.DAILY_CAP;
        uint8 fundsReason = _checkFunds(rule, amount);
        if (fundsReason != RefusalReason.NONE) return fundsReason;
        SpendSnapshot memory before = SpendSnapshot(rule.runs, rule.dayIndex, rule.spentInDay);
        rule.runs = before.runs + 1;
        rule.dayIndex = today;
        rule.spentInDay = spent + amount;
        if (!_pull(rule, amount)) {
            rule.runs = before.runs;
            rule.dayIndex = before.dayIndex;
            rule.spentInDay = before.spentInDay;
            return RefusalReason.TRANSFER_FAILED;
        }
        emit RuleExecuted(ruleId_, triggerKey_, amount);
        return RefusalReason.NONE;
    }

    function _percentOf(uint256 observed_, uint16 bps_) private pure returns (uint256) {
        uint256 denominator = AlkawariLimits.BPS_DENOMINATOR;
        return (observed_ / denominator) * bps_ + ((observed_ % denominator) * bps_) / denominator;
    }

    function _checkFunds(Rule storage rule_, uint256 amount_) private view returns (uint8) {
        IERC20Minimal token = IERC20Minimal(rule_.actionToken);
        if (token.allowance(rule_.owner, address(this)) < amount_) return RefusalReason.INSUFFICIENT_ALLOWANCE;
        if (token.balanceOf(rule_.owner) < amount_) return RefusalReason.INSUFFICIENT_BALANCE;
        return RefusalReason.NONE;
    }

    function _pull(Rule storage rule_, uint256 amount_) private returns (bool) {
        address token = rule_.actionToken;
        (bool ok, bytes memory returned) =
            token.call(abi.encodeCall(IERC20Minimal.transferFrom, (rule_.owner, rule_.recipient, amount_)));
        if (!ok) return false;
        if (returned.length == 0) return token.code.length != 0;
        return returned.length >= 32 && abi.decode(returned, (uint256)) == 1;
    }
}
