# FAILURE_MODES

Decided before writing the code that calls each dependency.

## Reactive engine (on-chain, Lasna / mainnet)
| Mode | Can it happen? | Guard chosen | Where | Test |
|---|---|---|---|---|
| Replay | Same log delivered twice, or a re-org on the origin chain re-emits | Executor keeps `usedTriggerKey[keccak(originChainId, txHash, logIndex, ruleId)]`; second delivery records `REPLAYED_TRIGGER` | `Executor.sol` | `rejects a trigger replayed for the same rule` |
| Fabricated log | Someone calls `react()` directly | `onlySystem` | `AlkawariEngine.sol` | `rejects react from any caller but the system contract` |
| Unbounded work | Many rules on one subscription or many schedule rules | Named caps `MAX_RULES_PER_SUBSCRIPTION`, `MAX_SCHEDULE_RULES`; createRule beyond cap is rejected at the executor (`CAPACITY_REACHED`) before the engine sees it | both | property test: react gas < 900k at caps |
| Revert in react | Bad decode | Check `opCode` and `data.length` before decoding; return without reverting on mismatch | engine | `ignores a log with the wrong topic count without reverting` |
| Out of funds | Engine debt > 0 stops everything | UI health panel reads `debt(engine)`; evidence script refuses to report a loop as healthy if debt > 0; README states who funds it | app, scripts | — |
| Subscription leak | Rule cancelled but subscription kept, still billed | Reference count per subscription key; unsubscribe at zero | engine | `unsubscribes when the last rule on a trigger is cancelled` |
| Clock | Block counts drift; Base Sepolia 200 ms blocks | Timestamps only for schedules, daily windows, expiry | engine, executor | A06 |

## Executor (Base, Unichain)
| Mode | Can it happen? | Guard chosen | Where | Test |
|---|---|---|---|---|
| Spoofed callback | Anyone calls `onTrigger` | `onlyServiceProvider` **and** `onlyCallbackSender(reactive_)`; tests prove each alone fails | `Executor.sol` | two tests |
| Over-spend | Amount above per-run or rolling daily cap | Record `PER_RUN_CAP` / `DAILY_CAP`, move nothing | executor | adversarial suite |
| Wrong recipient | Plan or caller tries another address | Recipient fixed in the rule at `createRule` by the owner; callback carries only `ruleId`, observed amount, trigger key | executor | `never sends to an address other than the rule's recipient` (property) |
| Token weirdness | Fee-on-transfer, non-standard return, revert | SafeERC20 inside try/catch → `TRANSFER_FAILED` recorded; token list allows only pinned tokens | executor, app | mock reverting token |
| Allowance short | User lowered approval | Record `INSUFFICIENT_ALLOWANCE` | executor | test |
| Callback in debt | Executor ETH balance runs out | UI shows executor balance and debt; `MIN_EXECUTOR_BALANCE` warning; rules aren't marked healthy when in debt | app | — |
| Callback starved of gas | Yes, seen live (D13, Base Sepolia tx `0x330d32beed736f7853d96a04a04118aaf413d78c528ea67685c9c32f022dbda4`): the callback proxy forwards less gas than the requested limit (~122k of 300k) because it keeps a reserve | `CALLBACK_GAS_LIMIT = 1_000_000`; the fork test checks a scaled budget against real USDC | engine constant, executor | `test_D13_realUsdcRuleExecutesWithinTheScaledForwardedGas_onTriggerUsed149004Gas` |
| Mocks understate real-token gas | Yes: MockUSDC `transferFrom` is far cheaper than Circle USDC (proxy + blacklist/reentrancy sentry); mock-only gas numbers are not evidence | Fork test against real USDC with a fresh zero-balance recipient (the costliest storage write); gas claims cite the fork run, not mocks | `test/fork/` | `RealUsdcGasTest` |
| Failed callbacks still billed | Yes (S5): a reverting callback costs about the same as a successful one, and its reason never reaches our logs (no `RuleRefused`; only the proxy's failure event) | Expected refusals return instead of reverting (D3); out-of-gas is still a revert, so the evidence script must read the proxy's failure event and record the run as failed | executor, scripts | `test_D13_callbackRevertsWithNoStateChangeAtTheObserved122kForwardedGas` |
| Pause race | User pauses while a callback is in flight | Executor checks `paused` at execution time; owner-only `pause`/`cancel` take effect on the next callback regardless of the engine | executor | test |

## Planner (Groq / OpenRouter)
| Mode | Can it happen? | Guard chosen | Where | Test |
|---|---|---|---|---|
| Invalid / partial JSON | Yes (S8 community reports) | Parse as `unknown`, strict Zod; failure → `MODEL_OUTPUT_INVALID`; **no repair, no retry with a different model** | `core/plan/parse.ts` | fixtures of broken outputs |
| 429 | Yes, 8K TPM | `PLANNER_BUSY` with `retryAfterSeconds` from headers; UI countdown; server-side token bucket persisted per process | `server/planner.ts` | fake 429 |
| Timeout | Yes | 20 s timeout → `PLANNER_TIMEOUT`; outcome is simply "no plan" (nothing on-chain can have happened) | server | test |
| Hallucinated address / token | Yes | Verifier V4/V5 (exact match, verbatim-in-prompt) | `core/verify/` | adversarial suite |
| Prompt injection in user text | Yes | The model's output is only a proposal; verifier is deterministic; summary is code-rendered | core | B3 |
| Model drift | Free models rotate | Model ID pinned per run; eval run records it | eval | — |

## Chain RPC (app + scripts)
| Mode | Can it happen? | Guard chosen | Where | Test |
|---|---|---|---|---|
| Read fails | Yes | Show `—` and "could not read"; never a cached or guessed value presented as current | app | component test |
| Tx broadcast unknown | Wallet returns no receipt within timeout | State `UNKNOWN`: show the tx hash and "check explorer"; **no resubmit button** for createRule until the hash resolves | app state machine | test |
| Log range limits | **Seen 2026-11-26:** public Base Sepolia RPC caps `eth_getLogs` at 200 blocks (= 40 s at 200 ms blocks); Lasna rejects very wide ranges ("block range too wide") | Evidence script and app read logs in chunks (≤ 200 blocks on Base Sepolia) starting from a known block (deploy block in `addresses.json`); never "from 0" | `scripts/evidence-loops.ts`, app | test with a fake RPC that rejects > 200 |
| Wrong network | User on another chain | Wallet switch request; refuse to build a tx for a chain not in `addresses.json` | app | test |

## Secrets
- `GROQ_API_KEY`, `OPENROUTER_API_KEY`, deployer private keys: env only, validated at
  startup, never logged. A test scans `evidence/` and build output for key patterns.
- Deployer keys are testnet-only on any shared machine; mainnet deploys from the
  user's own wallet.
