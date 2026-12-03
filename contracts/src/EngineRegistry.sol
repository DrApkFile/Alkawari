// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { AbstractReactive } from "@reactive/src/base/AbstractReactive.sol";
import { AlkawariLimits, Environment, LimitValues } from "./AlkawariLimits.sol";

abstract contract EngineRegistry is AbstractReactive {
    error NotOwner();
    error ExecutorAlreadyAdded();
    error ExecutorInvalid();
    error ExecutorLimitReached();

    struct RuleRef {
        uint256 chainId;
        address executor;
        uint256 ruleId;
        uint256 minAmount;
        uint256 expiresAt;
    }

    struct TriggerSubscription {
        uint256 chainId;
        address token;
        uint256 topic0;
        uint256 topic1;
        uint256 topic2;
        RuleRef[] refs;
    }

    struct ScheduleRef {
        uint256 chainId;
        address executor;
        uint256 everySeconds;
        uint256 nextRunAt;
        uint256 ruleId;
        uint256 expiresAt;
    }

    struct Location {
        uint8 kind;
        uint32 indexPlusOne;
        bytes32 subscriptionKey;
    }

    /// @notice A callback to an executor was requested for this rule and trigger.
    event TriggerForwarded(
        uint256 indexed chainId, address indexed executor, uint256 indexed ruleId, bytes32 triggerKey, uint256 observedAmount
    );
    /// @notice An executor's RuleCreated/RuleCancelled logs are now trusted and subscribed.
    event ExecutorAdded(uint256 indexed chainId, address indexed executor);
    /// @notice The engine watches this rule's trigger.
    event RuleRegistered(uint256 indexed chainId, address indexed executor, uint256 indexed ruleId, uint256 triggerKind);
    /// @notice The engine could not watch this rule (capacity or malformed trigger); it will never fire.
    event RuleNotRegistered(uint256 indexed chainId, address indexed executor, uint256 indexed ruleId, uint256 triggerKind);
    /// @notice The engine stopped watching this rule.
    event RuleUnregistered(uint256 indexed chainId, address indexed executor, uint256 indexed ruleId);
    /// @notice A trigger subscription was opened (first rule) or closed (last rule); key zero is the CRON subscription.
    event SubscriptionChanged(bytes32 indexed subscriptionKey, bool subscribed);

    address internal constant CRON_EMITTER = 0x0000000000000000000000000000000000fffFfF;
    uint256 internal constant CRON100_TOPIC0 = 0xb49937fb8970e19fd46d48f7e3fb00d659deac0347f79cd7cb542f0fc1503c70;
    uint256 internal constant CRON1000_TOPIC0 = 0xe20b31294d84c3661ddc8f423abb9c70310d0cf172aa2714ead78029b325e3f4;
    uint256 internal constant TRANSFER_TOPIC0 = uint256(keccak256("Transfer(address,address,uint256)"));
    uint256 internal constant APPROVAL_TOPIC0 = uint256(keccak256("Approval(address,address,uint256)"));
    uint256 internal constant RULE_CREATED_TOPIC0 = uint256(
        keccak256("RuleCreated(uint256,address,uint8,uint256,address,uint256,uint256,uint256,uint64,uint64,uint64)")
    );
    uint256 internal constant RULE_CANCELLED_TOPIC0 = uint256(keccak256("RuleCancelled(uint256)"));
    bytes32 internal constant CRON_SUBSCRIPTION = bytes32(0);

    address public immutable owner;
    uint256 public immutable cronTopic0;
    uint256 public immutable engineRulesPerSubscription;
    uint256 public immutable maxExecutors;
    uint256 public immutable engineScheduleRules;
    uint256 public executorCount;

    mapping(uint256 chainId => mapping(address executor => bool trusted)) public isExecutor;
    mapping(bytes32 subscriptionKey => TriggerSubscription) internal _subscriptions;
    mapping(bytes32 refId => Location) internal _locations;
    ScheduleRef[] internal _schedules;

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(Environment env_) {
        owner = msg.sender;
        LimitValues memory limits = AlkawariLimits.forEnvironment(env_);
        engineRulesPerSubscription = limits.engineRulesPerSubscription;
        maxExecutors = limits.maxExecutors;
        engineScheduleRules = limits.engineScheduleRules;
        cronTopic0 = env_ == Environment.Mainnet ? CRON1000_TOPIC0 : CRON100_TOPIC0;
    }

    /// @notice Trust an executor and subscribe to its rule lifecycle events. Owner only; at most maxExecutors; cannot be undone.
    function addExecutor(uint256 chainId_, address executor_) external onlyOwner {
        if (chainId_ == 0 || executor_ == address(0)) revert ExecutorInvalid();
        if (isExecutor[chainId_][executor_]) revert ExecutorAlreadyAdded();
        if (executorCount >= maxExecutors) revert ExecutorLimitReached();
        executorCount += 1;
        isExecutor[chainId_][executor_] = true;
        emit ExecutorAdded(chainId_, executor_);
        SYSTEM.subscribe(chainId_, executor_, RULE_CREATED_TOPIC0, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
        SYSTEM.subscribe(chainId_, executor_, RULE_CANCELLED_TOPIC0, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
    }

    /// @notice Number of rules watching one token-received subscription.
    function subscriptionSize(bytes32 subscriptionKey_) external view returns (uint256) {
        return _subscriptions[subscriptionKey_].refs.length;
    }

    /// @notice Number of registered schedule rules.
    function scheduleCount() external view returns (uint256) {
        return _schedules.length;
    }

    /// @notice A registered schedule rule by index.
    function scheduleAt(uint256 index_) external view returns (ScheduleRef memory) {
        return _schedules[index_];
    }

    /// @notice Key shared by every rule watching transfers of token_ on chainId_ to ownerTopic_.
    function subscriptionKeyFor(uint256 chainId_, address token_, uint256 ownerTopic_) public pure returns (bytes32) {
        return keccak256(abi.encode(chainId_, token_, ownerTopic_));
    }

    /// @notice Key shared by every rule of one owner watching one contract for one watch kind on chainId_.
    function watchKeyFor(uint256 triggerKind_, uint256 chainId_, address contract_, uint256 ownerTopic_)
        public
        pure
        returns (bytes32)
    {
        return keccak256(abi.encode(triggerKind_, chainId_, contract_, ownerTopic_));
    }

    function _refId(uint256 chainId_, address executor_, uint256 ruleId_) internal pure returns (bytes32) {
        return keccak256(abi.encode(chainId_, executor_, ruleId_));
    }
}
