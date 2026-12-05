import { parseAbi } from "viem";
import { CREATE_RULE_ABI } from "@alkawari/core";
import { GOALS_ERRORS_ABI } from "@alkawari/core/goals";

export const EXECUTOR_ERRORS_ABI = parseAbi([
  "error ActionInvalid()",
  "error AmountInvalid()",
  "error CapacityReached()",
  "error DecimalsMismatch(uint8 triggerDecimals, uint8 actionDecimals)",
  "error ExpiryInvalid()",
  "error IncompatibleBlocks()",
  "error LimitAboveMax()",
  "error LimitInvalid()",
  "error LoopRisk()",
  "error NotRuleOwner()",
  "error PercentInvalid()",
  "error RecipientInvalid()",
  "error RuleIsCancelled()",
  "error RuleNotFound()",
  "error RuleStateUnchanged()",
  "error ScheduleTooFrequent()",
  "error TokenNotAllowed()",
  "error TriggerInvalid()",
  "error AlertOnlyTrigger()",
  "error WatchCrossChain()",
  "error NotAnNft(address nft)",
  "error ERC20InvalidSpender(address spender)",
  "error ERC20InvalidApprover(address approver)",
  "error Error(string message)",
  "error Panic(uint256 code)",
]);

export const EXECUTOR_EVENTS_ABI = parseAbi([
  "event RuleCreated(uint256 indexed ruleId, address indexed owner, uint8 triggerKind, uint256 triggerChainId, address triggerContract, uint256 topic1, uint256 topic2, uint256 minAmount, uint64 everySeconds, uint64 firstRunAt, uint64 expiresAt)",
  "event RuleCancelled(uint256 indexed ruleId)",
  "event RulePaused(uint256 indexed ruleId)",
  "event RuleResumed(uint256 indexed ruleId)",
  "event RuleExecuted(uint256 indexed ruleId, bytes32 indexed triggerKey, uint256 amount)",
  "event RuleRefused(uint256 indexed ruleId, bytes32 indexed triggerKey, uint8 reason)",
  "event Alert(uint256 indexed ruleId, bytes32 indexed triggerKey, uint256 observedAmount)",
  "event Watched(uint256 indexed ruleId, bytes32 indexed triggerKey, address indexed counterparty, uint256 value, bytes32 originTx)",
]);

export const ENGINE_EVENTS_ABI = parseAbi([
  "event RuleRegistered(uint256 indexed chainId, address indexed executor, uint256 indexed ruleId, uint256 triggerKind)",
  "event RuleNotRegistered(uint256 indexed chainId, address indexed executor, uint256 indexed ruleId, uint256 triggerKind)",
  "event RuleUnregistered(uint256 indexed chainId, address indexed executor, uint256 indexed ruleId)",
  "event TriggerForwarded(uint256 indexed chainId, address indexed executor, uint256 indexed ruleId, bytes32 triggerKey, uint256 observedAmount)",
]);

export const PROXY_EVENTS_ABI = parseAbi(["event CallbackFailure(address indexed target, bytes payload)"]);

export const ON_TRIGGER_ABI = parseAbi([
  "function onTrigger(address reactive_, uint256 ruleId_, uint256 observedAmount_, bytes32 triggerKey_)",
  "function onWatch(address reactive_, uint256 ruleId_, bytes32 triggerKey_, address counterparty_, uint256 value_, bytes32 originTx_)",
]);

export const WATCH_READ_ABI = parseAbi([
  "function activeWatchesByOwner(address owner) view returns (uint256)",
  "function supportsInterface(bytes4 interfaceId) view returns (bool)",
]);

export const CANCEL_RULE_ABI = parseAbi(["function cancelRule(uint256 ruleId_)"]);

export const PREFLIGHT_ABI = [...CREATE_RULE_ABI, ...EXECUTOR_ERRORS_ABI, ...GOALS_ERRORS_ABI] as const;
