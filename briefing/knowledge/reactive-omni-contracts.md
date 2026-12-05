# Reactive Omni: reactive contracts

Researched: 2026-11-26
Primary sources (fetched):
- https://dev.reactive.network/reactive-contracts (Omni API reference)
- https://dev.reactive.network/reactive-library
- https://github.com/Reactive-Network/reactive-lib-omni (cloned, commit 3ade0dc, 2026-05-21)
- https://github.com/Reactive-Network/reactive-smart-contract-demos (cloned, commit 6fd02ce, 2026-10-07)

## What it actually is
A reactive contract is an ordinary Solidity contract deployed on Reactive Network
(mainnet 1597, Lasna testnet 5318007). It subscribes to event logs on other EVM
chains through the system contract. When a matching log appears, the system
contract calls the contract's `react(LogRecord)`. To act on another chain it asks
the system contract for a callback, which a callback proxy on the destination chain
delivers as a normal transaction.

## THIS IS NOT THE VERSION IN YOUR TRAINING DATA
Omni (live on Lasna since 2026-10-07, mainnet since 2026-10-28) removed the RVM.
Everything below is wrong for Omni and appears in most tutorials, old repos and
**the official demos repo, which is still legacy code**:

| Legacy (do NOT use) | Omni (use) |
|---|---|
| `vm` flag, `if (!vm)` in constructor, `vmOnly` modifier | no RVM; `onlySystem` on `react()` |
| `service.subscribe(...)` | `SYSTEM.subscribe(...)` |
| system address `0x0000000000000000000000000000000000fffFfF` | `0x8888888888888888888888888888888888888888` |
| `emit Callback(chainId, contract, gasLimit, payload)` | `SYSTEM.requestCallbackV_1_0(CallbackConfiguration_V_1_0{...})` |
| `lib/reactive-lib` (`abstract-base/`) | `reactive-lib-omni` (`src/base/`, `src/interfaces/`) |
| `LogRecord.topic_0` (underscored) | `LogRecord.topic0` |

The one legacy address still used on Omni: CRON events are emitted by
`0x0000000000000000000000000000000000fffFfF` (see below). One buildathon entrant
(Heir Vault) lost a deployment subscribing to CRON on 0x8888 instead.

## Library (reactive-lib-omni, verified from source)
- Install: `forge install Reactive-Network/reactive-lib-omni`. Import prefix used in
  docs: `@reactive/src/...` (set the remapping yourself; the repo ships none).
- `pragma solidity ^0.8.29`. Every file is `SPDX-License-Identifier: UNLICENSED`.
  Do not vendor it into our MIT repo; install it as a dependency at build time and
  say so in the README (another entrant, Spendguard, handles it the same way).
- Files: `src/base/AbstractReactive.sol`, `AbstractCallback.sol`, `AbstractPayer.sol`;
  `src/interfaces/IReactive.sol`, `ISystemContract.sol`, `ISubscriptionService.sol`,
  `IPayable.sol`, `IPayer.sol`.
- `AbstractReactive` gives `SYSTEM` (0x8888…), `REACTIVE_IGNORE`
  (`0xa65f96fc951c35ead38878e0f0b7a3c744a6f5ccc1476b313353ce31712313ad`) and
  `onlySystem`. It inherits `AbstractPayer`.
- `AbstractPayer` gives `pay(uint256)` (already caller-checked, never reimplement),
  internal `_coverDebt()`, payable virtual `receive()`, errors `NotAuthorized`,
  `InsufficientFunds`, `TransferFailed`.
- `IReactive.react(LogRecord calldata log_)`; the source uses `calldata`, the docs
  page shows `memory`. Match the interface in source.

## Minimal working shape
```solidity
pragma solidity ^0.8.29;
import { AbstractReactive } from "@reactive/src/base/AbstractReactive.sol";
import { ISystemContract } from "@reactive/src/interfaces/ISystemContract.sol";

contract Example is AbstractReactive {
    constructor(uint256 originChainId, address origin, uint256 topic0) payable {
        SYSTEM.subscribe(originChainId, origin, topic0, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
    }

    function react(LogRecord calldata log_) external onlySystem {
        bytes memory payload = abi.encodeWithSignature("onTrigger(address,uint256)", address(0), log_.topic2);
        SYSTEM.requestCallbackV_1_0(ISystemContract.CallbackConfiguration_V_1_0({
            chainId: DESTINATION_CHAIN_ID, recipient: EXECUTOR, gasLimit: 300000, payload: payload
        }));
    }
}
```

## Subscriptions
- `subscribe(chainId, contract, topic0, topic1, topic2, topic3)`; `unsubscribe` takes
  the same six and only removes an exact match.
- Wildcards: chainId `0` = any chain; contract `address(0)` = any contract on that
  chain; topic `REACTIVE_IGNORE` = any value. At least one criterion must be specific.
- **Equality only.** No ranges. Amount thresholds etc. must be checked in `react()`.
- Subscriptions live in the node, not in contract storage. Track them yourself.
- Allowed in the constructor **or at runtime, including from inside `react()`**.
  This is what makes our design work (rules registered by an event on the action
  chain, the engine subscribes to the trigger on the fly). Spike it: REALITY_SPIKES S3.

## LogRecord fields
`chainId, contractAddress, topic0..topic3, data, blockNumber, opCode, blockHash,
txHash, logIndex`.
- `data` holds only the non-indexed params, ABI-encoded.
- `opCode` = number of topics (3 for LOG3). Check it before decoding: a zero topic
  can be a real value.
- `blockHash`, `txHash` are `uint256`.
- Non-matching logs must **return without reverting**. A revert is caught, emitted as
  `ReactiveContractReverted`, and still billed.

## Callbacks from a reactive contract
- `requestCallbackV_1_0({chainId, recipient, gasLimit (uint64), payload})`.
- The first 160 bits of the payload are overwritten with the requesting reactive
  contract's address. Declare `address` as the first argument, pass `address(0)`.
- Minimum callback gas limit 100,000 (requests below are ignored, see economy file).
- Callbacks are billed to the recipient on the destination chain, not to the
  reactive contract.
- The system contract emits `CallbackRequest(uint256 indexed chainId, address indexed
  sender, address indexed recipient, CallbackVersion version, bytes configuration)`.
  Use this in the evidence script to link reactive tx → callback.

## CRON (schedules)
Emitted by the legacy system contract `0x…fffFfF` on Reactive itself, `topic0` per interval:

| Event | Interval | ≈ time | topic0 |
|---|---|---|---|
| Cron1 | every block | ~1 s | 0xf02d6ea5c22a71cffe930a4523fcb4f129be6c804db50e4202fb4e0b07ccb514 |
| Cron10 | 10 blocks | ~10 s | 0x04463f7c1651e6b9774d7f85c85bb94654e3c46ca79b0c16fb16d4183307b687 |
| Cron100 | 100 blocks | ~2 min | 0xb49937fb8970e19fd46d48f7e3fb00d659deac0347f79cd7cb542f0fc1503c70 |
| Cron1000 | 1000 blocks | ~17 min | 0xe20b31294d84c3661ddc8f423abb9c70310d0cf172aa2714ead78029b325e3f4 |
| Cron10000 | 10,000 blocks | ~3 h | 0xd214e1d84db704ed42d37f538ea9bf71e44ba28bc1cc088b2f5deca654677a56 |

Subscribe with `SYSTEM.subscribe(block.chainid, 0x…fffFfF, CRONx_TOPIC, IGNORE, IGNORE, IGNORE)`.
Billed on **every tick even if `react()` does nothing**; unsubscribe to pause. Block
numbers drift from wall-clock time: compare `block.timestamp`, never tick counts, for
"every day at" semantics.

## Payment (reactive side)
- The reactive contract pays for its own reactive transactions in REACT / lREACT.
- Fund via payable constructor, `receive()`, or `depositTo(address)` on the system
  contract. Funds must be there before the first event.
- Any debt > 0 stops all reactive transactions until cleared. Expose
  `coverDebt()` wrapping `_coverDebt()` if you want an external top-up path.
- Max gas per reactive transaction: 900,000 (from economy page). Keep `react()` bounded:
  no unbounded loops over rules.

## Known gotchas
- Live Lasna reaction transactions target SYSTEM. In the controlled goals proof,
  selector `0xcebbda8d` carries an engine address followed by a dynamic `LogRecord`
  tuple. Decode and re-encode that envelope before comparing its origin hash,
  chain, log index and payment fields; do not assume the outer transaction targets
  the engine. [Captured transaction](../../evidence/goals/live-proof/reaction-envelope-example.json)
  and `scripts/goals/live/verify-loops.ts` record the observed format.
- Official demos repo is legacy (verified in source: `vm`, `vmOnly`, `emit Callback`,
  `lib/reactive-lib`). Use it only as **behaviour descriptions**, never as code.
- Uniswap v4 pins solc 0.8.26; reactive-lib-omni needs ^0.8.29 (reported by the
  Lagless entrant). We do not use v4 in P0, so no conflict.
- Reactive MCP v0.1 (https://mcp.rnk.dev/mcp, public, no auth) can diagnose
  subscriptions/health; tool names may change.

## Unverified: confirm with a reality spike
- Subscribing from inside `react()` works on Lasna and costs within the 900k limit (S3).
- CRON on Lasna emits at the listed topics/intervals today (S4).
- Exact Lasna/mainnet fee parameters (`_gasPriceCoeffPer1000`, `_extraGas`) (S6).

## Explicitly out of scope
Uniswap v4 hooks, Hyperlane, Aave, leverage loops, bridges.
