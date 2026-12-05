// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {IPayable} from "@reactive/src/interfaces/IPayable.sol";
import {Environment} from "../AlkawariLimits.sol";
import {ExecutorConfig} from "../ExecutorConfig.sol";
import {TriggerKind, TriggerTokenConfig} from "../AlkawariTypes.sol";
import {GoalItem, GoalPlan, GoalPolicy, GoalReason} from "./GoalTypes.sol";

abstract contract GoalState is ExecutorConfig {
    error GoalInvalid();
    error GoalPriorityInvalid();
    error GoalLabelInvalid();
    error GoalPolicyChanged(uint64 expected, uint64 actual);
    error GoalPolicyMismatch();
    error GoalNotOwner();
    error GoalNotFound();
    error GoalAlreadyStopped();
    error GoalStateUnchanged();
    error GoalReentered();
    error GoalOnlySelf();
    error GoalTokenTransferFailed();
    error GoalReserveBreached();

    /// @notice The owner changed the shared policy without erasing already charged daily spending.
    event GoalPolicySet(address indexed owner, uint256 perDay, uint256 protectedBalance, bool paused, uint64 version);
    /// @notice The owner approved an ordered plan and committed to its code-written summary.
    event GoalPlanCreated(uint256 indexed planId, address indexed owner, bytes32 indexed summaryHash);
    /// @notice A selected entry received this exact token amount in the settled allocation.
    event GoalItemPaid(
        uint256 indexed planId,
        uint256 indexed itemIndex,
        bytes32 indexed triggerKey,
        uint256 amount,
        uint256 totalPaid,
        uint256 paidInPeriod
    );
    /// @notice A higher-priority due bill could not fit in full; earlier allocations may still settle.
    event GoalAllocationStopped(uint256 indexed planId, bytes32 indexed triggerKey, uint8 itemIndex, GoalReason reason);
    /// @notice This callback transferred no tokens; its trigger key will not be retried.
    event GoalRunRefused(uint256 indexed planId, bytes32 indexed triggerKey, GoalReason reason);
    /// @notice All lifetime targets are funded and the plan is permanently complete.
    event GoalPlanCompleted(uint256 indexed planId);

    address public immutable actionToken;
    uint256 public ruleCount;
    mapping(address owner => GoalPolicy) internal _policies;
    mapping(uint256 planId => GoalPlan) internal _plans;
    mapping(uint256 planId => GoalItem[]) internal _items;
    mapping(address owner => uint256 count) public activePlansByOwner;
    mapping(address owner => uint256 count) public activeSchedulesByOwner;
    mapping(bytes32 key => uint256 count) public activeOnSubscription;
    mapping(uint256 planId => mapping(bytes32 triggerKey => bool used)) public usedTriggerKey;
    bool internal _executing;

    modifier idle() {
        if (_executing) revert GoalReentered();
        _;
    }

    constructor(
        IPayable proxy_,
        address engine_,
        address token_,
        address[] memory tokens_,
        TriggerTokenConfig[] memory triggers_
    ) ExecutorConfig(proxy_, engine_, Environment.Testnet, tokens_, triggers_) {
        if (address(proxy_) == address(0) || engine_ == address(0) || tokenUnit[token_] == 0) revert GoalInvalid();
        actionToken = token_;
    }

    /// @notice Read a wallet's current shared policy, including version and historical day bucket.
    function getWalletPolicy(address owner_) external view returns (GoalPolicy memory) {
        return _policies[owner_];
    }

    /// @notice Read an approved plan; a zero owner means it does not exist.
    function getPlan(uint256 planId_) external view returns (GoalPlan memory) {
        return _plans[planId_];
    }

    /// @notice Read the ordered bill and savings entries with actual settled progress.
    function getItems(uint256 planId_) external view returns (GoalItem[] memory) {
        return _items[planId_];
    }

    function _today() internal view returns (uint64) {
        return uint64(block.timestamp / 1 days);
    }

    function _spent(uint64 day_, uint256 amount_) internal view returns (uint256) {
        return day_ == _today() ? amount_ : 0;
    }

    function _close(uint256 planId_, bool completed_) internal {
        GoalPlan storage plan = _plans[planId_];
        plan.cancelled = true;
        plan.completed = completed_;
        activePlansByOwner[plan.owner] -= 1;
        activeOnSubscription[plan.subscriptionKey] -= 1;
        if (plan.terms.triggerKind == TriggerKind.SCHEDULE) activeSchedulesByOwner[plan.owner] -= 1;
        if (completed_) emit GoalPlanCompleted(planId_);
        emit RuleCancelled(planId_);
    }
}
