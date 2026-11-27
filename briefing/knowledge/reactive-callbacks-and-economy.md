# Reactive Omni: callback contracts and fees

Researched: 2026-11-26
Primary sources (fetched):
- https://dev.reactive.network/callback-contracts
- https://dev.reactive.network/economy
- reactive-lib-omni source `src/base/AbstractCallback.sol`, `AbstractPayer.sol` (commit 3ade0dc)

## What it actually is
The destination-chain contract that receives callbacks. The chain's callback proxy
calls it. It must check two things: the caller is the proxy, and the reactive
contract stamped into the first argument is ours.

## Authentication (both checks are mandatory)
- `onlyServiceProvider`: `msg.sender == callback proxy`, else `NotAuthorized`.
- `onlyCallbackSender(reactive_)`: the injected first argument equals
  `_CALLBACK_SENDER`, else `CallbackNotAuthorized(sender, expected)`.
- One without the other is not authentication. A test must prove each alone fails.

## Shape
```solidity
import { AbstractCallback } from "@reactive/src/base/AbstractCallback.sol";
import { IPayable } from "@reactive/src/interfaces/IPayable.sol";

contract Executor is AbstractCallback {
    constructor(IPayable callbackProxy_, address engine_) payable AbstractCallback(callbackProxy_, engine_) {}

    function onTrigger(address reactive_, uint256 ruleId, uint256 observedAmount, bytes32 triggerKey)
        external onlyServiceProvider onlyCallbackSender(reactive_)
    { /* re-check rule, caps, replay; then act */ }
}
```
- `AbstractCallback` inherits `AbstractPayer`, so one contract cannot be both
  reactive and callback.
- `_CALLBACK_SENDER` is **immutable**: deploy order is engine → executor (with engine
  address) → tell the engine the executor address via an owner-only setter → fund both.
  A wrong engine address means redeploying the executor.

## Fees
- Formula: `fee = p_base · C · (g_used + K)` where `p_base = max(tx.gasprice, basefee)`,
  `C = _gasPriceCoeffPer1000 / 1000`, `K = _extraGas`. Reactive system-contract
  defaults: coefficient 1000, `_extraGas` 100,000, `_maxChargeGas` 50,000 (owner can
  change; read live with `cast call`). Callback proxy values are set per deployment:
  read them on each destination chain.
- Callbacks are paid by the **callback contract in the destination chain's native
  token** (ETH on Base/Unichain), not REACT. Fund with `depositTo(address)` on the
  proxy, or send ETH to the contract (then `pay()` settles automatically).
- Balance, reserves and debt are separate numbers. Reads: `debt(address)`,
  `reserves(address)` on the system contract / proxy; `getCallbacks(uint256)` on the
  system contract keyed by reactive tx hash.
- **Any debt > 0 stops service.** `BlacklistContract` fires when debt rises from zero,
  `WhitelistContract` when cleared. A callback contract in debt gets `InDebt` reverts.
- Failed executions are still charged (`ReactiveContractReverted`, `CallbackFailure`).
  So an executor that reverts on a cap breach still pays. Budget for it and prefer
  "record refusal and return" over revert for expected refusals (see PRD §6).
- Callback to an address with no code is rejected before any charge.
- Measured cost per callback on Base Sepolia: about **0.0000006–0.0000014 ETH**
  (S5 samples: 580,872,600,000 wei ≈ 0.00000058 ETH and 589,109,400,000 wei ≈
  0.00000059 ETH; the upper end is from later live runs, reported 2026-11-27).
  An earlier session note said 0.00058 ETH. That was a wei→ETH conversion error, 1000× too high.

## Gas limits
- Reactive transactions: max 900,000 gas.
- Callbacks: minimum 100,000 gas limit; lower requests are ignored. No documented max.
- The proxy reserves `_extraGas + _maxChargeGas` before calling; too little left ⇒
  `InsufficientGas`.
- **Observed (D13, Base Sepolia, tx `0x330d32beed736f7853d96a04a04118aaf413d78c528ea67685c9c32f022dbda4`):** the reserve comes out of the
  requested limit, it isn't added on top. With `gasLimit` 300,000 the callee got ~122k.
  Size the limit for callee work + reserve. Real USDC `onTrigger` to a fresh recipient
  used 149,004 gas on a fork.

## Design consequences for us
1. Expected refusals (cap reached, rule paused, replay) are **recorded as events and
   return normally**, so they are visible on-chain as named outcomes. Only
   authentication failures and impossible states revert.
2. The executor must stay funded with ETH on each action chain. The UI shows its
   balance and debt; `—` if the read fails.
3. CRON-driven rules cost REACT every tick. Use one shared CRON subscription and a
   bounded number of schedule rules (PRD constant `MAX_SCHEDULE_RULES`).

## Unverified: confirm with a reality spike
- Proxy fee parameters on Base Sepolia, Unichain Sepolia (S6).
- Whether a callback that returns normally but records a refusal is billed like any
  other callback (expected yes) (S5).
