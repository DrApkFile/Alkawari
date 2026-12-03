// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

interface IAlkawariExecutorEvents {
    /// @notice A rule was stored; the engine registers it from this log.
    event RuleCreated(
        uint256 indexed ruleId,
        address indexed owner,
        uint8 triggerKind,
        uint256 triggerChainId,
        address triggerContract,
        uint256 topic1,
        uint256 topic2,
        uint256 minAmount,
        uint64 everySeconds,
        uint64 firstRunAt,
        uint64 expiresAt
    );
    /// @notice The rule is permanently stopped; the engine unregisters it.
    event RuleCancelled(uint256 indexed ruleId);
    /// @notice The owner paused the rule; executor-local.
    event RulePaused(uint256 indexed ruleId);
    /// @notice The owner resumed the rule; executor-local.
    event RuleResumed(uint256 indexed ruleId);
    /// @notice Funds moved from the owner to the rule's recipient.
    event RuleExecuted(uint256 indexed ruleId, bytes32 indexed triggerKey, uint256 amount);
    /// @notice A trigger was refused with a RefusalReason code; nothing moved.
    event RuleRefused(uint256 indexed ruleId, bytes32 indexed triggerKey, uint8 reason);
    /// @notice A notify rule fired; nothing moved.
    event Alert(uint256 indexed ruleId, bytes32 indexed triggerKey, uint256 observedAmount);
    /// @notice A watch rule fired: the owner's approval (or NFT) log was seen; nothing moved.
    event Watched(
        uint256 indexed ruleId, bytes32 indexed triggerKey, address indexed counterparty, uint256 value, bytes32 originTx
    );
}

interface IAlkawariCallback {
    /// @notice Callback entry point; the proxy overwrites reactive_ with the requesting reactive contract.
    function onTrigger(address reactive_, uint256 ruleId_, uint256 observedAmount_, bytes32 triggerKey_) external;
    /// @notice Watch-rule callback entry point; never moves tokens.
    function onWatch(
        address reactive_,
        uint256 ruleId_,
        bytes32 triggerKey_,
        address counterparty_,
        uint256 value_,
        bytes32 originTx_
    ) external;
}

interface IERC20Minimal {
    /// @notice ERC-20 decimals.
    function decimals() external view returns (uint8);
    /// @notice ERC-20 balance.
    function balanceOf(address account_) external view returns (uint256);
    /// @notice ERC-20 allowance.
    function allowance(address owner_, address spender_) external view returns (uint256);
    /// @notice ERC-20 transferFrom.
    function transferFrom(address from_, address to_, uint256 amount_) external returns (bool);
}
