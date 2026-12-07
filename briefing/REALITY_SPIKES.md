# REALITY_SPIKES

Run these **before** building on each integration, on day 1–2, from the user's
machine (the planning workspace has no chain RPC access). Each spike is the smallest
call that proves the claim. Record result, date and tx hashes; pin verified
addresses in `contracts/addresses.json`.

| # | Claim (from docs/SDK) | Source | Spike | Result | Date | Decision |
|---|---|---|---|---|---|---|
| S1 | Full Omni loop works on Lasna: origin event on Base Sepolia → `react()` on Lasna → `requestCallbackV_1_0` → callback on Base Sepolia | reactive-contracts, callback-contracts docs | Deploy minimal `SpikeOrigin` (emits `Ping(uint256)`), `SpikeReactive` (subscribes in constructor, requests callback), `SpikeCallback` (AbstractCallback, records value). Emit Ping. Find the 3 tx hashes. | **confirmed**: `lastN()` = 1. Origin `0x3ce83E77c0eA5818Fa61600E9ACc9972884b9bf4` (deploy 0x8bd5b3fa…c981), reactive `0x4288d19b5Cd84D69c78D1064F0C84DB95c18651a` (deploy 0x35c2bd9f…79a1, 854,806 gas, Lasna block 9267606), callback `0xd8d7E29492bF061794b3907B6f883b10DDA139a9` (deploy 0x580c1617…a5d9), setDestination 0xec4b5dfc…79d4, ping 0xe4810d07…6d02 (Base Sepolia block 63714274). Base Sepolia proxy `0x476F…3585` confirmed. Reactive tx `0x734d82ea906559fd86389886f0cfe8674bcda001d0a8a9587cd85fb031a8f858` (Lasna block 9267822; `PingSeen` carries the origin tx hash 0xe4810d07…6d02, so the link is on-chain). Callback tx `0x0a1b673c0eda387619b7e183349ba86702618cf5eecff04fcfc71967c511c841` (Base Sepolia block 63714281, `Pinged` n=1). Loop = 7 Base Sepolia blocks after the ping (≈1.4 s at 200 ms; single sample, provisional; measure from block timestamps in the evidence script). | 2026-11-26 | Gate passed; build on it |
| S2 | Unichain Sepolia callback proxy is `0x775c9B990ADe401060B78D0e98684eEf8d2466C1` | origins-and-destinations (today) **vs** `0x9299472A6399Fd1027ebF067571Eb3e3D7837FC4` in FlowPilot / Proven READMEs | `cast code` on both on Unichain Sepolia; deploy S1's callback against the docs address and run the loop. If it fails, try the other and record. Require exactly one working answer. | **PASSED (live)**. Deployment 2's Unichain executor `0x4288d19b5Cd84D69c78D1064F0C84DB95c18651a`, built against `0x775c…66C1`, received a live callback through it: tx `0xd2a435feb40a8a2856be066acd73b8290e1e3527f5fe3b3adeec5f7875d3584a` (Unichain Sepolia block 68947551, `to` = `0x775c9B990ADe401060B78D0e98684eEf8d2466C1`, `RuleExecuted` 1 USDC + USDC `Transfer`); see [Cross-chain run 1](#cross-chain-run-1-2026-11-27). Earlier read-only evidence still holds: `0x775c…66C1` is a 218-byte proxy whose implementation `0xd00a7f9034337d900e68b20c0da45c3a4f1bf784` has code keccak `0x58346a43df5dfbbb297192e5cebf1617cdef9eade8463ae8896d481819649858`, identical to Base Sepolia's proxy implementation `0x49e4ac6954e39c006b0a31955a26a9655c7ce059`. `0x9299472A6399Fd1027ebF067571Eb3e3D7837FC4` is a 6,312-byte standalone contract, the pre-Omni proxy: **never use it**; the executor's bytecode contains it 0 times. | 2026-11-27 | Pinned `0x775c…66C1` in `script/Deploy.s.sol`; `0x9299…7FC4` refused by test |
| S3 | A reactive contract can call `SYSTEM.subscribe` from inside `react()`, and the new subscription delivers events | reactive-contracts ("subscribe … from inside react()") | `SpikeDynamic`: subscribes in constructor to `RuleCreated` on Base Sepolia; on that event, subscribes to `Ping` on Unichain Sepolia; emit Ping; expect react + callback. Measure gas of the subscribing react tx. | **confirmed** (variant on Base Sepolia only; Unichain variant pending S2). ORIGIN2 `0x1a6e8eda57496D4996Cfb9d01dBf3a0dd69B28e4`. `arm` → reactive tx `0xff4553a69a6b77c4adcd003bfd63f448ecbfc3cda6ded862bca9cc8e252b9852` (Lasna block 9268156) emitted `Armed`; **react() that calls SYSTEM.subscribe used 78,616 gas** (cap 900k). Ping on ORIGIN2 `0x8ce68d9ceeaa03efbf37819e4fff7f63e00f367ff1372f7ea8f49e01b1a50b73` (block 63716671) → callback `0x82c267726d4ee0de35599411d7adeefa73f69aefdfe425802459f3af34b6ac41` (block 63716675, `Pinged`, new triggerKey). | 2026-11-26 | D2 design confirmed: rules created by an origin-chain event, engine subscribes inside react() |
| S4 | CRON events come from `0x…fffFfF` on Lasna with the documented topic0s and intervals | reactive-contracts CRON table; Heir Vault entrant's note | Subscribe to Cron100; log ticks; record block numbers and timestamps. | **confirmed (emitter + topic)**: subscribeCron `0xb4cb94d976c7015c6c61988e29616fe505b3af4e8dec08c235cf036812f493b9` (block 9333635) → `CronSeen` in reactive tx `0x82d24e4d5dccd68ccf80f0048b850c2dad63dd5389d263db1ea919afeda18211` at block 9333701 (timestamp 1795736380), i.e. react ran in the block after the 100-multiple 9333700. Only one tick observed (stopped early to save lREACT); **interval not measured**, inferred. unsubscribeCron `0xbcd34cd7…2201` (block 9333749). | 2026-11-27 | Schedule trigger OK; engine uses block.timestamp for due checks so interval precision doesn't matter |
| S5 | A callback that returns normally after recording a refusal is billed like a success; a reverting callback is also billed | economy docs | SpikeCallback mode 1 (refuse+return) vs mode 2 (revert) | **confirmed**. Mode 1: ping `0xceaa2e35…9a24` (block 64074049) → `Refused` in callback tx `0x593af622e157d41328fdc9f276fd0678c20331bb47502a8aa6e2f6fceb1c56f9` (block 64074054), cost **580,872,600,000 wei**. Mode 2: ping `0xd55f91de…6c5a` (block 64074531) → no log from the callback contract; the **proxy** emitted a failure event (topic0 `0xc8313f695443128e273f1edfcec40b94b7deea8dfbeafd0043290d6601d999db`, indexed recipient = our callback) in tx `0x5e997466d3006158f884d111e90913bb86c903a46bd8dc04fef08f003ca0b313` (block 64074536), cost **589,109,400,000 wei**. Debt 0 throughout. The failure event's data holds the full payload: selector `0xd105eafa` (onPing) with the **reactive contract's address injected as the first argument** (0x4288…651a), confirming the payload-stamping rule. Event name not decoded yet (check `cast keccak "CallbackFailure(address,bytes)"`). | 2026-11-27 | D3 confirmed: refusals recorded + return (visible, same cost); reverts cost the same and hide the reason in our contract's logs |
| S6 | Fee parameters (`_gasPriceCoeffPer1000`, `_extraGas`, `_maxChargeGas`) on Lasna system contract and on Base/Unichain Sepolia proxies | economy docs (defaults 1000 / 100k / 50k; proxies set per deployment) | `cast call` each getter; compute expected cost per rule run. | partial: reactive contract balance 0.2 → 0.1623 lREACT after 3 reactive txs (2 callback requests + 1 subscribe) ⇒ **≈0.013 lREACT per reaction** (rough, Lasna gas price 100 gwei); debt 0. Getter values still to read. | 2026-11-27 | Budget + `MIN_EXECUTOR_BALANCE` |
| S7 | Unsubscribe with the exact six arguments stops delivery | reactive-contracts | After S3, unsubscribe the Ping subscription; emit Ping; expect no reactive tx. | **confirmed** (unsubscribe called by owner, not from react(); engine will call it from react() on `RuleCancelled`, same system call). disarm `0xce0848d71d5486d195eba4c71d632365d91eefbcc1caf1b75aee51b4bcdce9b4` (Lasna block 9333323, 36,339 gas) → ping on ORIGIN2 `0xe03ed389e6f89b6abb0b63f718d5c0e5a4993ac4b5336b684eb835982f5522de` (block 64070749) → no `PingSeen` on Lasna, no `Pinged` on Base Sepolia. **Live, from `react()` on the retired first engine (see Deployments):** two rules shared one trigger subscription. Dropping rule 1 (Lasna tx `0xc1584eedcfe04f8762492a63328125df221f51fef512442464310838053e80f4`, block 9345543) left the subscription open; dropping rule 2 (Lasna tx `0x5eaf49fdbfbef6dcc7e36943c01553d30ca9a2d85c870a246c282e7b6b3e0f20`, block 9345552) brought the count to 0 and closed it. | 2026-11-27 | Rule deletion design confirmed, including shared-subscription refcount live |
| S8 | Groq `openai/gpt-oss-120b` honours `response_format: json_schema, strict: true` for our exact plan schema | Groq docs (yes) vs community threads (ignored / 400 `json_validate_failed`) | 20 calls with the real schema and B1 prompts; count schema-valid replies, 400s, latency, tokens per call. | — | | Prompt size; strict vs best-effort |
| S9 | OpenRouter `:free` model returns valid JSON for the same schema; daily counter readable | OpenRouter docs | 5 calls; `GET /api/v1/key` before/after. Record model ID. | — | | Challenger choice |
| S10 | Reactive MCP at `https://mcp.rnk.dev/mcp` answers `get_rc_health` / `list_subscriptions` for our engine over HTTP from a server | Reactive MCP blog (v0.1) | Call with the S1 reactive address. | — | | P1 rule-health panel; drop if it fails |
| S11 | Mainnet (P1): engine on Reactive mainnet 1597, executors on Base 8453 and Unichain 130 with proxies from the docs table | origins-and-destinations | Repeat S1 with ≤ $5 of real funds. Record cost per loop. | — | | Mainnet go/no-go (decide by 2026-12-01) |
| S12 | Real USDC on Base/Unichain mainnet: address and decimals | token lists (verify on chain) | `cast call <usdc> "symbol()" / "decimals()"` on each chain | — | | Pin in token list |

Rules:
- When a spike disagrees with docs, the live result wins; keep both on record here.
- No override flag for pinned addresses. The deploy script reads `addresses.json` and
  refuses unknown chains.
- If S3 fails: fallback design (DECISIONS D2) is that rule creation happens on
  Reactive itself (user calls `engine.registerRule` on Lasna), costing the user a
  Reactive transaction. Record and update the PRD; don't silently change.

## Deployments

### Third deployment: **active** since 2026-12-03 (D47 watch triggers, D48 scope)
Deployed by the user with `contracts/script/deploy3-all.sh` in two runs (logs `/tmp/deploy3.log` and `/tmp/deploy3-b.log`, not committed). Each receipt below was read over RPC on 2026-12-03: status 1, from the deployer `0x2B40…f234` (approvals from the preview wallet), with the block, block time and gas as listed. Each address matches the one the dry run predicted (`evidence/rigour/dry-run-deployment3-2026-12-03T08-22-24Z.txt`).

| Step | What | Chain | Tx | Block | Block time (UTC) | Gas |
|---|---|---|---|---|---|---|
| A | Engine `0x1222F30d72E3f02393De018B0F918891a7e725CE`, funded with 0.5 lREACT | Lasna | `0x11b5b3893cb5c4318581f72215ee39117f8e632a909871b4563a3d2d73d73f37` | 9865649 | 15:59:24 | 2,464,114 |
| B | Executor `0x9cA7A8D95ccd2673e080Ba1b68D90C153b34b487`, funded with 0.0005 ETH | Base Sepolia | `0xf28b5878649899c0efc3e87dd12eac7f092e250a3164e8e7346fb49930c16cb0` | 66958561 | 15:59:41 | 2,718,339 |
| C | Executor `0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372`, funded with 0.0005 ETH | Unichain Sepolia | `0x286e52c7d69efaeaaba23e5bb6c1bdb243ed0a37b6155a2cb133ead3805e6af2` | 69461170 | 15:59:58 | 2,742,937 |
| D | `addExecutor(84532, 0x9cA7…b487)`, three logs | Lasna | `0xa9a4fde3f51686b3e38faa56e9230455b0699e536466757e9147049486996d2e` | 9865864 | 16:03:22 | 87,485 |
| E | `addExecutor(1301, 0xb7a3…e372)`, three logs; `executorCount` then read 2 | Lasna | `0x0538a8be4a90c7f322cec42d946c6cd82392d363b326e8ddcd833fe3d124fc24` | 9865878 | 16:03:38 | 70,361 |
| F | DEMO NFT `0x2CB6B1687C2520B0b7F94604B9BC76D4c1Dacc68` ("Alkawari DEMO NFT (testnet only)", symbol DEMO) | Base Sepolia | `0x4779b2c183a0c27760be0e6f69fa94d97cee6a308bf6035d45a7439e95ad8159` | 66959815 | 16:03:51 | 706,088 |
| F | mint DEMO #1 to the deployer | Base Sepolia | `0xc24ab8f9b6470b5b6bbe29fd3c08e0bf96c22efdfcbca2ea52bf5bd2715d4042` | 66959815 | 16:03:51 | 68,697 |
| F | mint DEMO #2 to the deployer | Base Sepolia | `0xf93ad59954ce65cc476d9fad7cc059827f39900707a53902ba42cc303be61c29` | 66959815 | 16:03:51 | 51,597 |
| G | Preview wallet `0x3b65…5084` approves 5 USDC to the Base executor (`Approval` 5,000,000) | Base Sepolia | `0x4dff202aff3aeedce13ce73e1ac222b889cc63e3615e5df4efb2a13d37fe0d2f` | 66960006 | 16:04:30 | 55,437 |
| G | Preview wallet approves 5 USDC to the Unichain executor (`Approval` 5,000,000) | Unichain Sepolia | `0x0572be0a289c9a39551a80b75de3547d46d0103a73089258498349524faecc70` | 69461459 | 16:04:47 | 55,425 |

- Immutables in the deployed bytecode, checked by the script before each `addExecutor` and re-read 2026-12-03: Base executor: engine 3 three times, Base proxy `0x476F…3585` five times, engine 2 zero, engine 1 zero; `_CALLBACK_SENDER` = engine 3, `_SERVICE_PROVIDER` = `0x476F…3585`. Unichain executor: engine 3 three times, Unichain proxy `0x775c…66C1` five times, pre-Omni proxy `0x9299…7FC4` zero, engine 1 zero; `_CALLBACK_SENDER` = engine 3, `_SERVICE_PROVIDER` = `0x775c…66C1`. The same counts as deployment 2's executors.
- The Unichain executor has **the same address as engine 2** on Lasna (same deployer and nonce on two chains), as DEPLOY-3 predicted.
- Engine 3 read on 2026-12-03: `owner` = deployer, `maxExecutors` 2, `executorCount` 2, balance 0.5 lREACT. Unichain `triggerEquivalent(84532, Base USDC)` = Unichain USDC.
- **Both STOPPED lines were read-after-write lag, not failures.** Run one stopped after step C: the Unichain executor's balance read 0 just after its deploy; it reads 500,000,000,000,000 wei. Run two (which skipped A to C) stopped after the Unichain approval: the allowance read 0 right after a status-1 tx whose `Approval` log shows 5,000,000; it reads 5,000,000. The script now reads each check up to three times, five seconds apart, before stopping, and says when a later read matched.
- Deploy broadcasts: `contracts/broadcast/Deploy.s.sol/5318007/` (`deployEngine-latest.json`, `addExecutor-latest.json` = step E, `run-1796313563316.json` = A, `run-1796313802250.json` = D, `run-1796313818224.json` = E), `84532/` (`deployExecutor-latest.json`, `deployDemoNft-latest.json`, `run-1796313579511.json` = B, `run-1796313830305.json` = F) and `1301/` (`deployExecutor-latest.json`, `run-1796313595112.json` = C). The preview approvals were `cast send`, so they have no broadcast file.
- Not done yet: Sourcify verification (`scripts/verify.sh` now names these contracts) and withdrawing engine 2's lREACT. Deployment 2's two live rules were cancelled and the live proofs ran on 2026-12-03 and 2026-12-04 (below).

#### D3 setup for the live proofs (2026-12-03 to 2026-12-04)
Sent by the user with `scripts/prove-d3.sh` (logs `evidence/prove-d3-2026-12-03T17-17-19Z.log`, `evidence/prove-d3-2026-12-04T05-53-03Z.log`, `evidence/prove-d3-2026-12-04T06-34-14Z.log`; each run stopped once, see the notes below). Each receipt was read over RPC on 2026-12-04: status 1, with the block and gas as listed. Owner `0x2B40…f234`, payer `0x34B3…C44A8`, recipient `0xA1dd…1D4b`.

| Step | Chain | Tx | Block | Gas | Result |
|---|---|---|---|---|---|
| Cancel deployment 2 rule 1 | Base Sepolia | `0x1f218b9ae60a34b3c5a88ce9dcd99445bfa1f06ee43f96a2e1d66c39d7ef9866` | 66981983 | 30,881 | cancelled; later probes revert `RuleIsCancelled` |
| Cancel deployment 2 rule 1 | Unichain Sepolia | `0xa8ec82a7dc5bbbf987208eb1d4e09f5f464601cb90fc4efb5d50ab967b8fbd99` | 69465842 | 30,881 | cancelled; later probes revert `RuleIsCancelled` |
| Owner approves 5 USDC to the executor | Base Sepolia | `0xdccfc0becb9dbbaad385db50a94cf2fd97c87089f4b09b1b8c3a6e1862509022` | 66982022 | 55,437 | allowance 5,000,000 |
| Owner approves 5 USDC to the executor | Unichain Sepolia | `0x3203042ec5a30cfd4d27281c51151308ccd40aa4899507b242b7ff1879ab037b` | 69465850 | 55,425 | allowance 5,000,000 |
| Rule 1, send-fixed: 1 USDC a run, 2 a day | Base Sepolia | `0xaa6882419de8867e3e7db68832f375a3f44df531a3fa1877cbf7970d4b121933` | 66982221 | 288,070 | `RuleCreated` rule 1; registered on Lasna in `0x2b0f152d7d924b16ac7758183625aa3e8661a1b4cf9e352352b5461a3115b286` (block 9869999) |
| Rule 1, cross-chain send-fixed: Base payment, Unichain USDC, same caps | Unichain Sepolia | `0x6f79bb0c387db50d67f3732a3f43b1e3971f3914d96cacbc4ea16fac25b9fd3c` | 69465913 | 287,494 | `RuleCreated` rule 1; registered on Lasna in `0xbefb89fd76cb44b95f87b5a87fc60b07e6368ff86f9beefecdf0ca6cc9fba6b5` (block 9870025) |
| Rule 2, DEMO NFT watch | Base Sepolia | `0x8b6df9260958a8d16b09f68191525cb82a2ecb59c4988586f90efb3ee86b6ce4` | 67209707 | 213,979 | `RuleCreated` rule 2; registered on Lasna in `0xfe29da00a282d1631ba1ab5644605eff6e44377ab830d6af27a889c4eea379cb` (block 9911624) |
| Rule 3, USDC approval watch, at least 2 USDC | Base Sepolia | `0x61b83a6f79fb5a70f1876212b128a5f3a5f753eea1de65710d6f7f40aefcb120` | 67209883 | 212,176 | `RuleCreated` rule 3; registered on Lasna in `0xa1d7e9b38fc57a89a6114348a63554e58de05e0b69633237c2907c846bd267cb` (block 9911656) |
| Owner re-approves 5 USDC (two payments had used 2) | Base Sepolia | `0x99046c93795c4181530280c620f1f813192d7ae394a761d277fc7ed7dc2fbc00` | 67221122 | 38,337 | allowance 5,000,000; rule 3 already existed, so this raised an alert (approval watch run, row 1) |
| Owner re-approves 5 USDC | Unichain Sepolia | `0xef44fe0516f0d68cdb471ab43bf9c193df3fa081aa12970471fd75f6f8c5311f` | 69513671 | 38,325 | allowance 5,000,000 |

- The three stops, all in the script, none on chain: run one (2026-12-03) read Unichain `ruleCount` 0 right after the rule's status-1 tx (RPC lag; reads now retry). Run two stopped reading the refusal reason: one `eth_getLogs` call over the whole range returned an error object that `jq` indexed as an array. Run three stopped at "Watched events for rule 3 is 2, expected 1": the count included the alert from the 5 USDC re-approval above, which is correct behaviour. Watch events are now matched by origin tx and value.
- Every result below was re-checked read only by `bash scripts/prove-d3-check.sh` at git a5357a3: `evidence/prove-d3-check-2026-12-04T07-04-42Z.log` (earlier passing checks from a dirty tree: `…T06-45-25Z.log`, `…T06-59-19Z.log`).

#### D3 leash and cross-chain run (2026-12-04)
The payer sent 0.5 USDC to the owner three times on Base Sepolia. Each payment's Lasna reaction forwarded to both rule 1s: Base (paid in Base USDC) and Unichain (paid in Unichain USDC), each with 1 USDC a run and 2 a day. Each result's block and gas were read over RPC on 2026-12-04; trigger keys are shortened to their first 8 hex digits and printed in full in the check log.

| # | Payment tx (0.5 USDC) | Lasna reaction | Base Sepolia result | Unichain Sepolia result | Trigger key |
|---|---|---|---|---|---|
| 1 | `0xe2ae97e899d23977490ce1a7daef4480938db883616eca4c925b321755d0ce1e` (block 67209976) | `0x1597afa2d49ccefdf722a174e4832da88f183a89271160237e394a3c3cb5f8dd` (block 9911673), two `TriggerForwarded` | `0xf21145e94bf5be0662b4258f6abcd91ec6f9318338f984b6bf0f8e6215968a8f` (block 67209984): executed, 1 USDC `Transfer` owner → recipient | `0xa6015e89a3756b4cafe401e55dbcbbb59063559319c0b1c09f099c128e10db4a` (block 69511438): executed, 1 USDC `Transfer` owner → recipient | `0x163ae7e1…` |
| 2 | `0xd5d3887de3936d15e0c39216c67f0d0a372eeaa57ccf6f1ea57b598a0bfed3f6` (block 67210307) | `0xe11fa4d9b3ce1c6c0e26274bc01f5a6379cc330b41a06d52270f41f94ddb8cd1` (block 9911734), two `TriggerForwarded` | `0xa4916f6379c5d57f9be18a81433d53ebfdf4e129ead13f89952f02fdad03662c` (block 67210317): executed, 1 USDC; 2 USDC sent today, the daily cap | `0x2184c13f54df8aefef604c2b0dcee5354ddeeada7f1534d60c5071a61d29e4d1` (block 69511505): executed, 1 USDC; the daily cap | `0x644b4ac0…` |
| 3 | `0xf9844ad77153936935dfd5712bb476778aa4d54ba16465d739113e1033bd3426` (block 67210639) | `0xf11240232cdd8f138b7be4ed072be949b50a9c5627a9db60872ef09a9ff02bf3` (block 9911796), two `TriggerForwarded` | `0x37ed707622ba4319d779152493c6c2c353ee32df750007d040811708f5c9fc11` (block 67210649): refused, reason 8 `DAILY_CAP`, no `Transfer` | `0x69dd64edfae69fba677f78644ab029784118c7bf1491009b0a1bc98a869af7f7` (block 69511571): refused, reason 8 `DAILY_CAP`, no `Transfer` | `0xbc467b25…` |

Both rules executed on the same two trigger keys and refused on the same one (`0xbc467b2566d28992dca5de8a9d67882d0772eac968346a5108eca033b0ebe19c`). Latency for these triggers is in C11 (`evidence/loops.csv`, rows `d3-leash-cross-chain`).

#### D3 NFT watch run (2026-12-04)
Rule 2 watches the owner's DEMO NFT (`0x2CB6…cc68`) leaving their wallet. It can only alert: the executor refuses a send action on a watch trigger (`AlertOnlyTrigger`, checked by a simulated `createRule` in the check log; nothing sent).

| Step | Chain | Tx | Block | Result |
|---|---|---|---|---|
| The owner transfers DEMO #1 to the payer | Base Sepolia | `0xcf870830f3f4dead180473d403fe0cbcaef586d565bc6e8f3c4a8ba885389622` | 67222155 | ERC-721 `Transfer` owner → payer, token ID 1 |
| Reaction | Lasna | `0xcf8b3ee5107a770e1268a950fc38869fabe4494ca12175b49df6d7b236dd9fc8` | 9913912 | one `TriggerForwarded` (84532, Base executor, rule 2) |
| Alert | Base Sepolia | `0x2cf62c880b0ad7727c9f41c1c1e7480248258c448facdf3587c7a270f20f48ac` | 67222164 | `Watched` rule 2: value 1 (token ID), counterparty the payer, origin tx `0xcf870830…9622` |

#### D3 approval watch run (2026-12-04)
Rule 3 watches the owner's Base USDC approvals of at least 2 USDC (2,000,000), to any spender.

| Approval by the owner | Tx | Block | Lasna reaction | Result |
|---|---|---|---|---|
| 5 USDC to the Base executor (the setup re-approval) | `0x99046c93795c4181530280c620f1f813192d7ae394a761d277fc7ed7dc2fbc00` | 67221122 | `0x5e6a25e2e49d7f883b133e96e61c736809a8e0a4a452e548b1b8c33e72672298` (block 9913719) | `Watched` in `0xc5400f098d328feeccb259cda10bdf89807dfc201772263bd8fe4944db76c90f` (block 67221129): value 5,000,000, spender the executor |
| 3 USDC to the payer | `0xe93b198a0a0dd0697d8f38ee3901b922af6703cee356c3b0cf85395f2a85d86b` | 67222238 | `0x9f9ec693829300ad6161ad0da8bac2dc0df3644aaed064da56c04098c905968f` (block 9913927) | `Watched` in `0x63c1cc4928764fbf1671a523f8c04d53bebf2fef00af0f672545d575bd26c9b8` (block 67222246): value 3,000,000, spender the payer |
| 1 USDC to the payer (below the threshold) | `0x7c287f221a60a366c14bc5f3cda4ef4fb90960fd8d054c5ccfb1d0ef480f88f9` | 67222260 | none: engine 3 emitted no `TriggerForwarded` in Lasna blocks 9913920–9914100 (to 06:41:45 UTC) besides the 3 USDC one | no `Watched` event from this tx, read at 07:05 UTC; rule 3 has exactly the two events above |


### Second deployment: **retired** 2026-12-03, superseded by D47 (was active from 2026-11-27: D13 gas limit 1,000,000, D14 withdraw)
Retired means the app now creates rules on deployment 3. Engine 2 and both executors are still on chain; its two live rules were cancelled on 2026-12-03 (see D3 setup above), and every proof below stands.
Each receipt below was checked over RPC on 2026-11-27: status 1, with the block and gas as listed.
- Engine `0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372` (Lasna), deployed in `0xe203ffa8159610b774df8f4c1123ac638a02d54294ca58e6bd5520453e3f88d3` (block 9385865, 2,105,972 gas), funded with 0.3 lREACT.
- Executor `0x697ee576c5909c06Cf2326924d31a8b0a2273750` (Base Sepolia), deployed in `0x7a8cb9bd47cc5a48359db0891f94f881ad1b8502182e3b8952da73d57c4921dd` (block 64356963, 2,194,563 gas), funded with 0.0001 ETH. Action and trigger token: Circle USDC `0x036CbD53842c5426634e7929541eC2318f3dCF7e`.
- `addExecutor` on the engine: `0x1946a53f890054a2f4bd105f735ae579ff42cd8decbdfca0eb2bea1108551d23` (Lasna block 9386435).
- Rule 1, send-fixed: 1 USDC per run, 2 USDC per day, paid to `0xA1ddEB46A1060C8970E68C3dA34427B1a7B91D4b`. Owner `0x2B40C3271B664f096D888569577dA82bFF6Cf234`. Created in `0x374960b9b50b01f05a6f7c2431218cc1f26a9501cb6cef60135b696227f58c72` (Base Sepolia block 64358787), registered by the engine in `0xb0a9778390637c215f8b94469092503e8a78e67b9189a6dd4558acd304550b63` (Lasna block 9386505).
- Owner's USDC approval of 5 USDC to the executor: `0xd8722c5fe3df4e22f27c577d103bef6f624b6ffa9fab037ee38ccda0c01fd44d` (block 64358971).
- lREACT came from the Ethereum Sepolia faucet: `0x3a174253672e5508a5d397588eb439029447e88882f037454558c82e6a16a5ac` (0.01 ETH → 1 lREACT; see knowledge/networks-and-addresses.md).
- Deploy broadcasts: `contracts/broadcast/Deploy.s.sol/5318007/` and `contracts/broadcast/Deploy.s.sol/84532/` (`*-latest.json` and the `run-1795793*.json` files).

#### Leash run 1 (2026-11-27)
The payer `0x34B3A8f0F307DcE5985378864Ad8c266B2cC44A8` sent 0.5 USDC to the rule owner three times on Base Sepolia. Each payment triggered rule 1. The result txs are callbacks through the proxy `0x476F…3585`:

| # | Payment tx (0.5 USDC) | Block | Result tx | Block | Result |
|---|---|---|---|---|---|
| 1 | `0x89339aba12a4c53579a7cdc62bba6e0f8c96bd6834c3ccd71a28bf07407b7bb1` | 64360214 | `0xa422b7e43f071df6a99a4ed2afe1b7f11b55dc850ac849ef6d24cb2aee5a29bd` | 64360220 | executed, 1 USDC (`RuleExecuted` + USDC `Transfer` owner → recipient) |
| 2 | `0x30eeb5af01a30156eef90bcd9715d9feb14c372342a8ec7485161fc0af44c80c` | 64360377 | `0x72de9952cbd32e65e496877abf0ea11cc2b9d5cad5f40a4f2c79f88d9ef28968` | 64360383 | executed, 1 USDC (`RuleExecuted` + USDC `Transfer` owner → recipient) |
| 3 | `0xf7bb2c2c61fad85e4b37d8ec271b1d99c248ce6ad9d1729e7ccc866f02eb9597` | 64361203 | `0x05b23a1bd4d3eb57d8417e9928a76049b82bb79180ffc5f24ab44eb45028300e` | 64361208 | refused, reason 8 `DAILY_CAP` (`RuleRefused` only, no `Transfer`) |

Final USDC balances (read 2026-11-27): recipient **2.0**, owner **15.0**.
Each result came 5–6 Base Sepolia blocks after its payment, roughly 1–1.2 s at 200 ms blocks. Block counts are not a latency measurement. The measured latency is C11: `scripts/latency.ts` computes it from block timestamps into `evidence/loops.csv` and `evidence/latency.json` (2026-12-03).
Run 1's callback forwarded 811,001 gas to `onTrigger`, read from a local `cast run --trace-printer` replay because public RPCs refuse `debug_traceTransaction`. See D13.

#### Unichain Sepolia part (2026-11-27)
Each receipt below was checked over RPC on 2026-11-27: status 1, with the block and gas as listed.
- Executor `0x4288d19b5Cd84D69c78D1064F0C84DB95c18651a` (Unichain Sepolia), deployed in `0x3ed01a3b018559fa9627711a0a5eecf990b280fb6e4967bc523bb6254011fd58` (block 68946857, 2,219,118 gas), funded with 0.001 ETH (constructor value; balance at the deploy block read as 1,000,000,000,000,000 wei). Action token: Unichain USDC `0x31d0220469e10c4E71834a79b1f276d740d3768F`; trigger token: Base Sepolia USDC `0x036C…CF7e`.
- Immutables checked in the deployed bytecode before `addExecutor` (re-read 2026-11-27): engine `0xb7a3…e372` appears 3 times, proxy `0x775c…66C1` 5 times, pre-Omni proxy `0x9299…7FC4` 0 times.
- `addExecutor(1301, 0x4288…651a)` on the engine: `0x5e81c2516629e8b5f31f5a5374ea1c93ac9594fe9231288f4bb4a944459875ab` (Lasna block 9391906, 70,373 gas). Logs: `ExecutorAdded(1301, 0x4288…651a)` and two system subscriptions to the executor's `RuleCreated` / `RuleCancelled`. The engine now reads `executorCount` = 2 = `maxExecutors` (MAX_EXECUTORS reached).
- Cross-chain rule 1, send-fixed: trigger is Base Sepolia USDC received by the owner `0x2B40…f234`; action is 1 Unichain USDC per run, 2 per day, paid to `0xA1ddEB46A1060C8970E68C3dA34427B1a7B91D4b`. Created in `0xaf2d483a78dfc1bf406e6f08802e6c6069e126c7c1e3805c02828b2179e06b3d` (Unichain block 68947107, `RuleCreated` rule 1, trigger chain 84532), registered by the engine in `0xdb1ef2076b52c81e230e4f2adcf28d696ae13d58de2c72b0686fe6042dccfc6a` (Lasna block 9391956, `RuleRegistered(1301, 0x4288…651a, 1, 1)`, the only log).
- No new subscription: the registration emitted no `SubscriptionChanged`. Since the engine's deploy block, the only `SubscriptionChanged` is the one for Base rule 1 (`0xb0a97783…0b63`, key `0x7c9d0af45e672fbc8453f3475c3ac0cbffcdf70cdfd05edf4b7614570d96d266`), and `subscriptionSize` of that key now reads 2.
- Owner's Unichain USDC approval of 5 USDC to the executor: `0xc19969a967b4f2c83781f3622747e6cb057318c6f6238570f45a974632d49c2b` (Unichain block 68947162, `Approval` 5,000,000).
- Deploy broadcasts: `contracts/broadcast/Deploy.s.sol/1301/` and `contracts/broadcast/Deploy.s.sol/5318007/run-1795799478930.json` / `addExecutor-latest.json`.

#### Cross-chain run 1 (2026-11-27)
The payer `0x34B3A8f0F307DcE5985378864Ad8c266B2cC44A8` sent 0.5 USDC to the rule owner once on Base Sepolia. That single trigger fired the rules on both chains, and each one applied its own caps:

| Step | Chain | Tx | Block | Result |
|---|---|---|---|---|
| Payment (0.5 USDC) | Base Sepolia | `0x86d50df49ea65a9773094b47cdbad66e4d0209d1a99372785f5fd8852106fb52` | 64390541 | USDC `Transfer` payer → owner, 500,000 |
| Reaction | Lasna | `0xbebff28826a5d7f109eb08f9fd069022624c8927354c5d7000cb762b23951c1b` | 9392366 | two `TriggerForwarded`: (1301, `0x4288…651a`, rule 1) and (84532, `0x697e…3750`, rule 1), both with observed 500,000 |
| Base rule 1 | Base Sepolia | `0xe5dd267227f10c536624d214198023651065863e19ce087fc441289565e76248` | 64390546 | refused, reason 8 `DAILY_CAP` (`RuleRefused` only, no `Transfer`; 2 USDC already sent today in leash run 1) |
| Unichain rule 1 | Unichain Sepolia | `0xd2a435feb40a8a2856be066acd73b8290e1e3527f5fe3b3adeec5f7875d3584a` | 68947551 | executed, 1 USDC (`RuleExecuted` 1,000,000 + Unichain USDC `Transfer` owner → recipient), via proxy `0x775c…66C1` |

Both results and both `TriggerForwarded` logs carry trigger key `0x91482c522c502de6e7f07328dc06f2ac22186aa2bc01620699438ea74452797d`.
Recipient's Unichain USDC balance afterwards (read 2026-11-27): **1,000,000** (1.0 USDC).
Latency for this run is measured in C11 from block timestamps (`evidence/loops.csv`, 2026-12-03).

### First deployment: **retired** 2026-11-27, superseded by D13
- Engine `0x7A34bC2F99B460D7929420Fa9f47a02ce0B43106` (Lasna), executor `0xCea53cb962758B1212810b9DBB78b4f4c7EE0584` (Base Sepolia). Requested a 300,000 callback gas limit, which starved real USDC (D13), so it was replaced. Recorded under `retired` in `contracts/addresses.json`; deploy scripts must not use it.
- Its earlier evidence stays valid and on record: deploy broadcasts in `contracts/broadcast/Deploy.s.sol/`, rule creation (`createRule` txs `0x92e8b10e2c9071350418429661ae34e114d3b88adf39409081f2f696bf3a2305`, `0xba12ee751b17ec5052c8fae7cacdddad65388cf2b62628f9d098bed05e003367`), and the failed callback in D13.
- Shutdown on Base Sepolia:
  - Rule 1 cancelled: `0x35f9c36f790556ed1d1cec84393f8a4ee0cfef4382f94474aa63a296a5039602` (block 64136561)
  - Rule 2 cancelled: `0xa9806bf29d4b68a997326c8f9b2cd1be8a56514e8c0298b8b64c284a8f3560bb` (block 64136613)
  - USDC approval to the old executor set to 0: `0x0437919473e9d352eb144776300021a4bb23b8090675fd264e412782014cfa54` (block 64137125)
- Shutdown on Lasna (engine reacting to the cancellations):
  - Rule 1 dropped: `0xc1584eedcfe04f8762492a63328125df221f51fef512442464310838053e80f4` (block 9345543)
  - Rule 2 dropped, subscription count reached 0: `0x5eaf49fdbfbef6dcc7e36943c01553d30ca9a2d85c870a246c282e7b6b3e0f20` (block 9345552)
- Leftover engine balance: **0.0725742 lREACT**, stranded because the first engine had no withdraw (D14).

## Income-to-goals controlled live proof

A controlled owner and controlled recipients exercised real testnet contracts through the live app. The read-only checker re-reads origin receipts, the SYSTEM transaction envelope and delivered log, callback receipts, historical balances, policies, targets and final cleanup. This establishes the cases below for this run; it is not a general security, mainnet, schedule or real-user-demand claim.

| Case | Origin on Base | Reactive reaction | Action-chain result | Observed result |
|---|---|---|---|---|
| Payment 1: base | 0x7abd29100d24c5904a703b8d6dca6ee2b9f4a33fd3baa6548732c67c3bd71d8a | 0xa5c5c1386b087c5747efb2952a7d9f356934e8122d1177db687550e54751c301 | 0xafe2166e3aa098734aa1f1a470cc479dcefae9a48eb00a0120d4802c1916fde8 | Settled 0.01 USDC |
| Payment 1: priority | 0x7abd29100d24c5904a703b8d6dca6ee2b9f4a33fd3baa6548732c67c3bd71d8a | 0xa5c5c1386b087c5747efb2952a7d9f356934e8122d1177db687550e54751c301 | 0x85923a37103d66c76c784da427bae86b19cc4072b2a7fc7c5c5bcba043221bf9 | Settled 0.02 USDC |
| Payment 2: priority | 0xc539cc641a51de31bb2f85c1fbf8e0a4abe07f2edce17e9439ab555d38287a4a | 0x798c10e1bdeda2a0f213acc3636cdee607eb00c20875c521d17ab9fe14f62f66 | 0x47b22dc0685f1ea3f477c13bcc1185b41ba293d3e25a2f15a7d14b0fafc7ceba | Settled 0.005 USDC |
| Payment 3: priority | 0x0600fb1374d9cf9e7a310df90dc9f0e76fe50e6e9173cd1b1c2fe499d36ac3e8 | 0x714a82a02772fe4b1329c2a41ac6ba5014986e146507ecb69f1aa39d808b4f28 | 0x54bf5d773b2b64592eef444583aacc0f2bd12e9a951e20ef57394aae1fe3167e | WALLET_DAILY_CAP |
| Payment 3: shared | 0x0600fb1374d9cf9e7a310df90dc9f0e76fe50e6e9173cd1b1c2fe499d36ac3e8 | 0x714a82a02772fe4b1329c2a41ac6ba5014986e146507ecb69f1aa39d808b4f28 | 0xafb3e1ccacdb9da108553c29f5df65c2c4ce2c7b650e831b655337b244b02260 | Settled 0.005 USDC |
| Payment 4: priority | 0x3332f4816dde4f29d3469d449e139e261f6e28dc9a9ee73b98c6089419383401 | 0xc40f04d770efb0e48f8c8657b97aaf0043e90920d31d2c101232d61f255d489e | 0x94e929131467df4c1114913e9bc3c17c6f72dedb2f2b5aaec340dcfec6a7b2f0 | WALLET_DAILY_CAP |
| Payment 4: shared | 0x3332f4816dde4f29d3469d449e139e261f6e28dc9a9ee73b98c6089419383401 | 0xc40f04d770efb0e48f8c8657b97aaf0043e90920d31d2c101232d61f255d489e | 0x0824232d8ce7e9e4bc1896b7ed15b0c26316a1b1ef80959fdb48f36c7615d0e7 | WALLET_DAILY_CAP |
| Payment 5: shared | 0x212c0226a3feea4f92243aa3a6bc02c3bce7e2fb6900ac63788e1f40d4e84083 | 0xcdbbd2e8f9f43586f6912311456c7b382c36d719cdc6cc3f2a5a5e7fa3605a8e | 0x678c01f721fd6811aed467257c2e755fc89047c328eb09a211c92cf8504cf9f7 | PROTECTED_BALANCE |

Evidence: `evidence/goals/live-proof/report.json`, generated by `npx tsx scripts/goals/live/verify.ts`. Earlier failed planning, RPC, browser and checker attempts remain alongside it. The recurring bill was paid first, the savings contribution stopped at its target, separate plans exhausted one wallet cap, and a later policy edit preserved charged spending while its balance floor refused another callback. All proof plans were closed and both allowances revoked.
