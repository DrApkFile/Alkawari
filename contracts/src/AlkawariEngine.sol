// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { ISystemContract } from "@reactive/src/interfaces/ISystemContract.sol";
import { AlkawariLimits, Environment } from "./AlkawariLimits.sol";
import { TriggerKind } from "./AlkawariTypes.sol";
import { IAlkawariCallback } from "./IAlkawari.sol";
import { EngineRegistry } from "./EngineRegistry.sol";
import { EngineWatch } from "./EngineWatch.sol";

contract AlkawariEngine is EngineWatch {
    /// @notice The owner moved amount of this engine's reaction-fee balance to recipient.
    event Withdrawn(address indexed recipient, uint256 amount);

    error WithdrawToZeroAddress();

    uint256 internal constant TRANSFER_DATA_LENGTH = 32;
    uint256 internal constant TRANSFER_OP_CODE = 3;
    uint256 internal constant NFT_TRANSFER_OP_CODE = 4;
    uint256 internal constant RULE_CREATED_OP_CODE = 3;
    uint256 internal constant RULE_CANCELLED_OP_CODE = 2;

    constructor(Environment env_) payable EngineRegistry(env_) {}

    /// @notice Pay outstanding Reactive debt from this contract's balance.
    function coverDebt() external {
        _coverDebt();
    }

    /// @notice Owner only: send amount_ of the engine's lREACT (reaction-fee balance) to to_. Holds no user funds.
    function withdraw(address payable to_, uint256 amount_) external onlyOwner {
        if (to_ == address(0)) revert WithdrawToZeroAddress();
        uint256 available = address(this).balance;
        if (amount_ > available) revert InsufficientFunds(amount_, available);
        emit Withdrawn(to_, amount_);
        (bool sent,) = to_.call{ value: amount_ }("");
        if (!sent) revert TransferFailed();
    }

    /// @notice Entry point for subscribed logs; returns without reverting on anything it does not recognise.
    function react(LogRecord calldata log_) external onlySystem {
        if (log_.contractAddress == CRON_EMITTER) {
            _onCron(log_);
        } else if (isExecutor[log_.chainId][log_.contractAddress]) {
            _onExecutorLog(log_);
        } else {
            _onTokenLog(log_);
        }
    }

    function _onTokenLog(LogRecord calldata log_) private {
        bool erc20Shape = log_.opCode == TRANSFER_OP_CODE && log_.data.length == TRANSFER_DATA_LENGTH;
        if (log_.topic0 == TRANSFER_TOPIC0 && erc20Shape) {
            _onTransfer(log_);
        } else if (log_.topic0 == APPROVAL_TOPIC0 && erc20Shape) {
            uint256 value = abi.decode(log_.data, (uint256));
            _onWatchLog(log_, WatchHit(TriggerKind.APPROVAL_GIVEN, value, address(uint160(log_.topic2)), 0, 0));
        } else if (log_.topic0 == TRANSFER_TOPIC0 && log_.opCode == NFT_TRANSFER_OP_CODE && log_.data.length == 0) {
            _onWatchLog(log_, WatchHit(TriggerKind.NFT_SENT, log_.topic3, address(uint160(log_.topic2)), 0, 0));
        }
    }

    function _onExecutorLog(LogRecord calldata log_) private {
        if (
            log_.topic0 == RULE_CREATED_TOPIC0 && log_.opCode == RULE_CREATED_OP_CODE
                && log_.data.length == RULE_CREATED_DATA_LENGTH
        ) {
            _register(log_.chainId, log_.contractAddress, log_.topic1, abi.decode(log_.data, (RuleCreatedData)));
        } else if (log_.topic0 == RULE_CANCELLED_TOPIC0 && log_.opCode == RULE_CANCELLED_OP_CODE) {
            _unregister(log_.chainId, log_.contractAddress, log_.topic1);
        }
    }

    function _onTransfer(LogRecord calldata log_) private {
        if (log_.topic0 != TRANSFER_TOPIC0 || log_.opCode != TRANSFER_OP_CODE) return;
        if (log_.data.length != TRANSFER_DATA_LENGTH) return;
        bytes32 key = subscriptionKeyFor(log_.chainId, log_.contractAddress, log_.topic2);
        RuleRef[] storage refs = _subscriptions[key].refs;
        uint256 size = refs.length;
        if (size == 0) return;
        uint256 observed = abi.decode(log_.data, (uint256));
        if (observed == 0) return;
        bytes32 triggerKey = keccak256(abi.encode(log_.chainId, log_.txHash, log_.logIndex));
        SubscriptionChange memory closed;
        uint256 drops;
        for (uint256 i = size; i > 0; --i) {
            RuleRef storage ref = refs[i - 1];
            if (block.timestamp >= ref.expiresAt) {
                if (drops == AlkawariLimits.MAX_EXPIRED_DROPS_PER_REACT) continue;
                ++drops;
                SubscriptionChange memory dropped = _dropExpiredTriggerRef(key, i - 1);
                if (dropped.changed) closed = dropped;
            } else if (observed >= ref.minAmount) {
                _forward(ref.chainId, ref.executor, ref.ruleId, observed, triggerKey);
            }
        }
        _closeSubscription(closed);
    }

    function _onCron(LogRecord calldata log_) private {
        if (log_.chainId != block.chainid || log_.topic0 != cronTopic0) return;
        SubscriptionChange memory closed;
        uint256 drops;
        for (uint256 i = _schedules.length; i > 0; --i) {
            ScheduleRef storage schedule = _schedules[i - 1];
            if (block.timestamp >= schedule.expiresAt) {
                if (drops == AlkawariLimits.MAX_EXPIRED_DROPS_PER_REACT) continue;
                ++drops;
                SubscriptionChange memory dropped = _dropExpiredScheduleRef(i - 1);
                if (dropped.changed) closed = dropped;
                continue;
            }
            uint256 scheduledRunAt = schedule.nextRunAt;
            if (block.timestamp < scheduledRunAt) continue;
            schedule.nextRunAt = block.timestamp + schedule.everySeconds;
            bytes32 triggerKey = keccak256(abi.encode("cron", schedule.ruleId, scheduledRunAt));
            _forward(schedule.chainId, schedule.executor, schedule.ruleId, 0, triggerKey);
        }
        _closeSubscription(closed);
    }

    function _forward(uint256 chainId_, address executor_, uint256 ruleId_, uint256 observed_, bytes32 triggerKey_)
        private
    {
        emit TriggerForwarded(chainId_, executor_, ruleId_, triggerKey_, observed_);
        SYSTEM.requestCallbackV_1_0(
            ISystemContract.CallbackConfiguration_V_1_0({
                chainId: chainId_,
                recipient: executor_,
                gasLimit: AlkawariLimits.CALLBACK_GAS_LIMIT,
                payload: abi.encodeCall(IAlkawariCallback.onTrigger, (address(0), ruleId_, observed_, triggerKey_))
            })
        );
    }
}
