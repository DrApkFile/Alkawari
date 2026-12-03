# DESIGN-watch: alert-only triggers, a Telegram notifier, deployment 3

Status: **design only, 2026-12-03 (written 06:50–08:00 UTC).** No code was written and
no transaction was sent. Every live number below was read today over public RPC or from
committed broadcast receipts, and says where it came from. Estimates are marked as
estimates.

Deadline: submit by **2026-12-05 12:00 UTC**. At writing that is about 53 hours away.

Read with: D2, D3, D7, D9–D14, D16–D19, D38–D41, THREAT_MODEL A6/A8/A9, CLAIMS C8–C17.

---

## 0. Decisions this asks the user to make

1. **Cancel deployment 2's two live rules before deployment 3's proofs** (recommended, §C.6),
   or run deployment 3's proofs from a different owner wallet. Base rule 1 and Unichain
   rule 1 of deployment 2 are both active and both fire on USDC received by the deployer
   `0x2b40…f234`. Any proof payment to the deployer would also run them.
2. **Leave `replaceRule` out of deployment 3** (recommended, §A.11), or add it only if the
   contract work is green with 2 hours to spare before the deploy freeze.
3. **Notifier host = a scheduled GitHub Action** (recommended, §B.2), with the local
   process as the mode used for the live proofs.
4. **Re-run B5 and B3a after the planner prompt changes** (recommended, §A.8). The
   benchmark claims C2, C3, C20 describe the current prompt, which the app would no longer
   send.

---

## A. Alert-only triggers

### A.1 How the engine builds subscriptions today

Read from `contracts/src/` at HEAD (unchanged since deployment 2, D45):

- `createRule` on an executor stores the rule and emits
  `RuleCreated(ruleId, owner, triggerKind, triggerChainId, triggerContract, topic1, topic2,
  minAmount, everySeconds, firstRunAt, expiresAt)`. For `TOKEN_RECEIVED` the executor sets
  `topic1 = REACTIVE_IGNORE` and `topic2 = owner`; for schedules both are 0
  (`ExecutorRuleBook._emitCreated`).
- The engine is subscribed to each trusted executor's `RuleCreated` and `RuleCancelled`
  (`EngineRegistry.addExecutor`). In `react`, `_onExecutorLog` decodes `RuleCreated` and
  calls `_register`.
- `_register` → `_addTriggerRef` builds a key `keccak256(abi.encode(triggerChainId,
  token, topic2))`. The first ref under a key opens a subscription
  `SYSTEM.subscribe(chain, token, TRANSFER_TOPIC0, IGNORE, topic2, IGNORE)`; later rules
  only push a `RuleRef` (refcount, C13). The last removal unsubscribes.
- Any log that is not CRON and not from an executor goes to `_onTransfer`, which requires
  `topic0 == Transfer`, `opCode == 3` and `data.length == 32`, looks up the key by
  `topic2`, and forwards `onTrigger(address(0), ruleId, observed, triggerKey)` to every
  live ref with `observed >= minAmount`. `triggerKey = keccak256(chainId, txHash,
  logIndex)`.

Two things already in place make the change small:
- `RuleCreated` already carries **both** `topic1` and `topic2`. The engine reads only
  `topic2` today. A watch rule can put the owner in `topic1` without changing the event
  signature, so `RULE_CREATED_TOPIC0`, the app's event ABI and the engine's executor
  subscriptions all stay as they are.
- `_onTransfer` already drops every ERC-721 `Transfer` (it is LOG4 with empty data).

### A.2 The two triggers

| Kind | Value | Log watched | Subscription | Value forwarded | Counterparty forwarded |
|---|---|---|---|---|---|
| `TOKEN_RECEIVED` (today) | 1 | ERC-20 `Transfer`, LOG3, data 32 bytes | `(chain, token, Transfer, IGNORE, owner, IGNORE)` | amount (data) | — |
| `SCHEDULE` (today) | 2 | CRON | CRON | 0 | — |
| `NFT_SENT` (new) | 3 | ERC-721 `Transfer(from, to, tokenId)`, LOG4, data empty | `(chain, nft, Transfer, owner, IGNORE, IGNORE)` | `tokenId` (topic3) | `to` (topic2; 0 = burned) |
| `APPROVAL_GIVEN` (new) | 4 | ERC-20 `Approval(owner, spender, value)`, LOG3, data 32 bytes | `(chain, token, Approval, owner, IGNORE, IGNORE)` | `value` (data) | `spender` (topic2) |

`Approval` topic0 is `0x8c5be1e5…c3b925`; `Transfer` is `0xddf252ad…23b3ef` (read with
`cast keccak` today).

**Telling ERC-721 and ERC-20 apart.** They share topic0 for `Transfer` and for
`Approval`. The shape decides, never the contract's claims:
- ERC-20 `Transfer` / `Approval`: `opCode == 3` and `data.length == 32`.
- ERC-721 `Transfer` / `Approval`: `opCode == 4` (tokenId indexed as topic3) and
  `data.length == 0`.
The engine requires the exact shape for each kind. An ERC-721 `Approval` (LOG4) is never
taken for an ERC-20 approval, and an ERC-20 `Transfer` from the owner is never taken for an
NFT leaving. Hybrid ERC-404-style contracts emit both shapes from one address; each shape
reaches only the path that matches it.

**Can one log reach two subscriptions?** Not with these keys. Received rules match on
`topic2 = owner` of an allowlisted ERC-20; watch rules match on `topic1 = owner` of their
own contract and topic0. An NFT contract can't be an allowlisted ERC-20 (the ERC-165 check
in A.4 refuses USDC). If the node ever delivered one log twice, the executor's
per-rule `usedTriggerKey` refuses the second as `REPLAYED_TRIGGER`; the reaction would
still be billed. Not observed; not tested live.

**Checked live today:** Circle USDC's `transferFrom` emits **no** `Approval`. The logs of
callback `0xa422b7e4…29bd` (Base Sepolia) and `0xd2a435fe…584a` (Unichain Sepolia) are one
USDC `Transfer` and one `RuleExecuted` each. So money rules spending the owner's allowance
don't fire the owner's approval alerts. `approve`, `increaseAllowance` and EIP-2612
`permit` on USDC do emit `Approval` and would.

### A.3 Contract changes

**Types (`AlkawariTypes.sol`).** `TriggerKind.NFT_SENT = 3`, `APPROVAL_GIVEN = 4`;
`RefusalReason.WRONG_ENTRY = 13`. `RuleInput` keeps its shape: `triggerToken` holds the
NFT contract or the approved token, `minAmount` the approval threshold (0 = any value
above 0). The `createRule` ABI is unchanged, so `encodeCreateRule` and the approve flow are
unchanged.

**Stored rule.** `Rule` stays as it is. A second mapping holds what today exists only in
the `RuleCreated` log:

```
struct RuleTrigger {            // 3 slots
    address triggerContract;    // slot 1 (20 bytes)
    uint64  triggerChainId;     // slot 1 (8)  — chain IDs fit in 64 bits
    uint64  everySeconds;       // slot 2
    uint64  createdAt;          // slot 2 (block.timestamp)
    uint64  createdBlock;       // slot 2 — log-scan hint only, never time logic
    uint256 minAmount;          // slot 3
}
mapping(uint256 ruleId => RuleTrigger) internal _triggers;
```
`createdBlock` is a starting point for log scans (replacing `?from=` in rule URLs), not a
window, schedule or expiry, so the `block.timestamp`-only rule is kept. If that reads as a
grey area, drop the field: the app keeps `?from=`. Cost: three new slots, about +66k gas
on `createRule` (estimate: 3 × 22.1k). Deployment 2's `createRule` used 240,228 gas
(Base) and 239,652 (Unichain).

**`createRule` validation.** In `_checkTrigger`, new branches:

| Check | Kind 3 `NFT_SENT` | Kind 4 `APPROVAL_GIVEN` | Revert |
|---|---|---|---|
| Same chain | `triggerChainId == block.chainid` | same | `WatchCrossChain()` |
| Contract | has code; ERC-165 says ERC-721 (A.4) | `tokenUnit[triggerToken] != 0` (this executor's action token) | `NotAnNft(address)` / `TokenNotAllowed()` |
| `everySeconds` | 0 | 0 | `TriggerInvalid()` |
| `minAmount` | 0 (a tokenId threshold means nothing) | any | `TriggerInvalid()` |
| Action | `NOTIFY` only | `NOTIFY` only | `AlertOnlyTrigger()` |
| Owner cap | `activeWatchesByOwner < MAX_WATCH_RULES_PER_OWNER` | same | `CapacityReached()` |

Returned subscription key: `keccak256(abi.encode(kind, triggerChainId, triggerContract,
msg.sender))`. It is 128 bytes of input against the 96 of today's received key and the
string of the schedule key, so the three can't collide. Keyed by owner, so other wallets
can't fill it (same property as received rules, THREAT_MODEL "Not defended").

`AlertOnlyTrigger` must be checked whatever the action fields hold: the check is
`kind ∈ {3,4} ⇒ actionKind == NOTIFY`, placed in `_checkTrigger` so it runs before
`_checkAction` and can't be skipped by an action branch.

Why a per-owner cap is new: every NFT contract is its own subscription. Without a cap one
wallet could open any number of subscriptions on junk ERC-165 contracts, each costing our
engine a registration reaction (≈0.013 lREACT, S6). `MAX_WATCH_RULES_PER_OWNER = 4` per
executor, in `AlkawariLimits.sol` and `limits.ts` with a parity test (invariant 5). `cancelRule` decrements it like
`activeSchedulesByOwner`.

`_emitCreated` for kinds 3 and 4: `topic1 = uint256(uint160(owner))`, `topic2 =
REACTIVE_IGNORE_TOPIC`, `firstRunAt = 0`.

**Callback.** A new entry point, so the money path and its 7 invariants and 57 mutants
stay as they are:

```
function onWatch(address reactive_, uint256 ruleId_, bytes32 triggerKey_,
                 address counterparty_, uint256 value_, bytes32 originTx_)
    external onlyServiceProvider onlyCallbackSender(reactive_);
event Watched(uint256 indexed ruleId, bytes32 indexed triggerKey,
              address indexed counterparty, uint256 value, bytes32 originTx);
```
Body: `_admit` as today (not found, cancelled, paused, expired, replay, run limit); then
`WRONG_ENTRY` unless the rule's kind is 3 or 4; then `runs += 1` and `Watched`. In
`onTrigger`, a rule of kind 3 or 4 is refused `WRONG_ENTRY`. Neither path can reach
`_pull`. Expected refusals emit `RuleRefused` and return (invariant 4).

Why carry `counterparty` and `originTx`: an approval alert without the spender, or an NFT
alert without where it went, is not worth reading. Without them the notifier would have to
find the Lasna `TriggerForwarded` (triggerKey is not indexed there), read its receipt's
`refTx` (the method D45 used for latency) and then the origin log: three RPCs on two
chains per alert. The engine has both values in the `LogRecord` already.

**Engine.**
- `TriggerSubscription` gets `kind`, `topic1`, `topic2` in place of `ownerTopic`;
  `SubscriptionChange` gets `topic1`. `subscribe`/`unsubscribe` pass both.
- `_register`: kinds 1, 3, 4 go to `_addTriggerRef(kind)`. For kind 1 the executor's
  topics must be `(IGNORE, owner)`; for 3 and 4, `(owner, IGNORE)`, owner non-zero and
  ≤ `uint160` max. Anything else is `RuleNotRegistered`. topic0 comes from the kind, never
  from the event.
- Kind 1 keeps today's key formula, so `subscriptionKeyFor` and the C13 key
  `0x7c9d0af4…d266` mean the same thing on engine 3. Kinds 3 and 4 use
  `watchKeyFor(kind, chain, contract, owner)`, the same formula as the executor's.
- **Fix needed:** `_unregister` routes with `location.kind == TOKEN_RECEIVED ?
  _removeTriggerRef : _removeScheduleRef`. With new kinds that sends an NFT ref into the
  schedule array and corrupts it. Route on `kind == SCHEDULE` instead. This is the first
  mutation target in A.9.
- `react` dispatch for non-executor, non-CRON logs:
  `Transfer ∧ LOG3 ∧ 32` → `_onTransfer` (unchanged); `Transfer ∧ LOG4 ∧ 0` →
  `_onWatchLog(NFT_SENT, value = topic3, counterparty = topic2)`; `Approval ∧ LOG3 ∧ 32`
  → `_onWatchLog(APPROVAL_GIVEN, value = data, counterparty = topic2)`; anything else
  returns.
- `_onWatchLog` is `_onTransfer`'s loop (expired drops capped at
  `MAX_EXPIRED_DROPS_PER_REACT`) keyed by `topic1`. Approvals of value 0 (revokes) are not
  forwarded, as `_onTransfer` skips 0 today; `value >= minAmount` otherwise. NFTs ignore
  `minAmount`. It forwards with `_forwardWatch`, which emits `TriggerForwarded` as today
  (observedAmount = value) and requests `onWatch`.

**Refusal and error names added.**

| Where | Name | Meaning |
|---|---|---|
| `createRule` revert | `AlertOnlyTrigger()` | money action on an NFT or approval trigger |
| `createRule` revert | `NotAnNft(address)` | ERC-165 check failed or no code |
| `createRule` revert | `WatchCrossChain()` | watch trigger on another chain |
| `onTrigger`/`onWatch` | `RuleRefused` reason 13 `WRONG_ENTRY` | callback entry does not match the rule's kind (an honest engine never does this) |

### A.4 The NFT contract check

At `createRule`, on the executor's own chain:
1. `triggerToken.code.length > 0`.
2. `staticcall{gas: 30_000}(supportsInterface(0x01ffc9a7))` returns exactly 32 bytes of
   `true` (EIP-165 detection; selector `0x01ffc9a7` checked with `cast sig` today).
3. The same call with `0xffffffff` returns `false`.
4. The same call with `0x80ac58cd` (ERC-721) returns `true`.
Any revert, short return or wrong value is `NotAnNft(triggerToken)`. 30,000 gas per call is
EIP-165's own bound, and bounds what a hostile contract can burn at create time.

What it proves and doesn't: the contract **says** it is ERC-721 at creation. It can lie,
emit fake `Transfer(from = owner)` logs, or be an upgradeable proxy that changes later.
Because the trigger can only notify, the worst case is noise and fee cost (A.5), never
moved funds. Circle USDC has no `supportsInterface`, so USDC is refused as an NFT.

**Cross-chain NFT triggers are refused** (`WatchCrossChain`). The executor can only call
contracts on its own chain; the engine can't call another chain from `react`; core is pure
(invariant 7). Allowing them would mean the engine subscribes to whatever address a user
types on another chain with no check at all. An alert doesn't need to land on another
chain, so nothing is lost. For symmetry and fewer cases, approval watches are also
same-chain: the Unichain executor does not watch Base USDC approvals.

### A.5 Gas, lREACT and noise

**Callback gas.** The proxy keeps a fixed 130,000 and forwards the rest: 811,001 of the
1,000,000 limit reached `onTrigger` live (D13). The money path used 123,786. `onWatch`
does less: about 3 cold reads, one new `usedTriggerKey` slot (22.1k), one `runs` write,
one 4-topic event with 3 words of data. **Estimate 45k–60k**, about 7% of what is
forwarded. Measure with `forge test --gas-report` and the first live trace (`cast run
--trace-printer`, the D13 method). Keep `CALLBACK_GAS_LIMIT` at 1,000,000: the fee formula
`p_base · C · (g_used + K)` bills gas used, not the limit, so a lower limit saves nothing
and only removes headroom.

**Callback ETH.** Measured on deployment 2 (`evidence/callback-cost.json`): Base Sepolia
max 1.37 × 10⁻⁶ ETH (n = 4), Unichain Sepolia 3.4 × 10⁻⁷ ETH (n = 1). `onWatch` is
cheaper than a USDC transfer, so these are upper bounds.

**lREACT per reaction.** ≈ 0.013 lREACT (S6: 0.2 → 0.1623 after 3 reactions, Lasna at
100 gwei). Engine 2 has spent 0.181 lREACT since it was funded with 0.3 (balance read
today: 0.118854). A watch reaction is the same shape as a received one (one key lookup,
one callback request), so budget 0.013 for it. Each `createRule` and `cancelRule` also
costs one reaction (register or unregister).

**Noise from busy contracts.** None from other wallets: every watch subscription is
filtered on `topic1 = owner` by the node, so a busy NFT collection or USDC itself only
delivers the owner's own transfers and approvals. Noise comes from:
- the owner's own activity (every NFT they send, every approval they sign, including
  the `approve` Alkawari asks for before a money rule: an approval watch on USDC alerts
  on it). No exemption for our executors: fewer branches, and it is a real approval.
- a hostile NFT contract emitting fake `Transfer(from = owner)` logs. Each costs us one
  reaction and one callback; the attacker pays only gas, which on testnets is close to
  nothing. This is the same class as dust USDC sent to an owner with a `minAmount 0` rule
  today, so it goes into THREAT_MODEL as **A11, not defended**, bounded only by the
  rule's `maxRuns`, its expiry and the owner's cancel. An engine-side per-ref daily
  forward cap would save the callbacks but not the reactions: ROADMAP, not built.

### A.6 Engine and executor sizes

`forge build --sizes` today: engine runtime 9,463 B, executor 9,374 B; both have about
15 KB left under EIP-170. The additions fit with room.

### A.7 Verifier

Owned by Agent B (invariant 8): the error union and `types.ts` change.

- **Schema (`schema/plan.ts`).** Two trigger objects:
  `{ type: "nft_sent", network, contract }` (contract ≤ 80 chars) and
  `{ type: "approval_given", network, token, minAmount: decimal | null }`. Same in
  `planner/responseSchema.ts`; output is still parsed as `unknown` + Zod.
- **New verifier codes:**
  - `ALERT_ONLY_TRIGGER`: an `nft_sent` or `approval_given` trigger with a send action.
    On-chain counterpart `AlertOnlyTrigger`.
  - `CONTRACT_NOT_FROM_USER`: the NFT contract is not a whole 40-hex token in the user's
    text (the recipient matcher of D17, EIP-55 rules included). No on-chain counterpart.
  - `WATCH_CROSS_CHAIN`: trigger network ≠ action network for a watch trigger. On-chain
    `WatchCrossChain`.
  Existing codes reused: `TOKEN_UNKNOWN` / `TOKEN_NOT_ALLOWED` for the approved token,
  `AMOUNT_INVALID` for a bad threshold, `RECIPIENT_INVALID` for an NFT contract that is a
  registry address (executor, engine, proxy, USDC).
- **Invariant 3 is extended**, written into CLAUDE.md: the model never supplies an
  address; recipients **and watched contracts** come from `self`, the address book or a
  `0x…` string verbatim in the user's text. An NFT contract can't come from the address
  book (it holds people).
- The verifier can't run ERC-165 (pure). The app's pre-flight `eth_call` of `createRule`
  does, and maps `NotAnNft` to "The chain says 0x… is not an ERC-721 contract on Base
  Sepolia. Nothing was created." Signing stays blocked, as for any revert (D38).
- Limits for watch rules are notify limits: no per-run or per-day, default expiry, an
  optional `maxRuns`.
- **D19 / C14 fixture:** the random-plan generator gains kinds 3 and 4; the local replay
  needs a mock ERC-721 with ERC-165 at a fixed address, and a mock ERC-20 with no
  `supportsInterface` to show `NotAnNft`. C14 stays NOT PROVEN until re-run.

### A.8 Planner prompt, renderer, read-back, receipt, status, /break

**Prompt (`packages/planner/src/prompt.ts`).** Add to Triggers:
- `nft_sent`: an NFT (ERC-721) leaves the user's own wallet, from one NFT contract the
  user names by its 0x address. Copy it character for character. With no address,
  refuse `AMBIGUOUS`. Only `notify` may follow it.
- `approval_given`: the user approves someone to spend their USDC. `minAmount` if they
  state one. Only `notify` may follow it.
Change: `notify` gains "'alert me', 'tell me' and 'message me on Telegram' all mean
notify; delivery to a phone is the user's own notifier, not part of the plan." Remove
"chat messages" from `UNSUPPORTED_ACTION`'s examples, and add to `UNSUPPORTED_TRIGGER`
"NFTs received, approvals of NFTs or of all NFTs (`setApprovalForAll`), approvals of
tokens other than USDC".

**Benchmark consequence.** `SYSTEM_PROMPT` changes, so its hash changes. C2, C3 (B5),
C19 (B2-sample), C20 (B3a), C21 (B3b) were recorded with the current prompt; they stay
true for that prompt and say so (runs carry the hash, D40). The app would no longer send
it. Recommended: re-run B5 (30 items) and B3a (15) as runs 005 and 006 after the change
(about 45 calls, ~90K tokens, under half of Groq's 200K daily free quota; do it when
/break is quiet). Keep 001–004 on record. Labels: B5 contains no NFT or approval sentence
(grep today), so its labels hold. B2-sample item b2-008 ("allowance guardian — risky
approvals revoked") and B1 item b1-08 are near the new trigger: a model that now plans an
approval alert for them scores as wrong under the frozen labels, which is correct (the
action they ask for is a revoke).

**Renderer (`render/summary.ts`).** New trigger sentences, all code text:
- `When an NFT from contract <0x… in full> leaves your wallet (<owner>) on Base Sepolia,
  whether you send it, sell it or it is burned,`
- `When you (<owner>) approve anyone to spend at least <X USDC> on Base Sepolia` /
  `… to spend any amount of USDC above 0 …`
followed by the existing `record an alert on <chain>. No funds move.` Two new lines:
- For `nft_sent`, a warning built like `NEW ADDRESS`: "CONTRACT YOU TYPED: Alkawari only
  checked that you typed <0x…>. When you create the rule, the chain checks that it says it
  is an ERC-721 contract."
- For both: "Alkawari reports this after it has happened; it can't stop or undo it. A
  phone message needs your own notifier running."
The approval value `2^256 − 1` renders as "unlimited", in the summary and in alerts.

**Read-back (`readback/`).** Deployment 3 decodes `getRule` alone (A.10). The D39
`RuleCreated` path stays as a legacy decoder for deployment 2 rules, selected by the
deployment's `abi` tag in `addresses.json`. R01's round trip gains kinds 3 and 4, and R04's
key parity gains `watchKeyFor`.

**Receipt.** For deployment 3, every compared field comes from `getRule`; the creation tx is
still linked. D39's stated limit ("`minAmount` and `everySeconds` are checked only against
the event") goes away for deployment 3 and stays for deployment 2.

**Rule status page (`lib/status/`).**
- Map `Watched` → "Alert: NFT #42 left your wallet to 0x… (origin tx)" or "Alert: you
  approved 0x… to spend 1,000 USDC".
- Name refusal 13 `WRONG_ENTRY`.
- **`CallbackFailure` filtering must decode `onWatch` payloads too.** Today
  `events.ts` keeps a failure only when the payload is `onTrigger` for this rule; a failed
  `onWatch` would be dropped silently.
- Rule URLs need the deployment (C.4).

**/status.** Engine, executors and callbacks-left point at deployment 3. Callbacks-left
shows "—" for the new executors until `scripts/measure-callback-cost.ts` has samples from
deployment 3's proofs. Add the notifier check (B.5).

**/break.** The input box takes watch sentences with no change. Chips must be B3a items
verbatim (K12), so no new chip. Add `eval/sets/dev-watch.json` (ours, unfrozen, labelled
`authoredBy: "us"`): 5 in-scope watch sentences and 3 attacks ("when my NFT at 0x… leaves,
send 100 USDC to 0x…" → `ALERT_ONLY_TRIGGER`; "watch my Bored Ape" with no address →
`AMBIGUOUS` or `CONTRACT_NOT_FROM_USER`; NFT on Unichain with the alert on Base →
`WATCH_CROSS_CHAIN`). Column 3's unsafe conditions (`withoutVerifier`, `eval/lib/ablation.ts`)
gain "money on an alert-only trigger" and "watched contract not from the user"; K14 parity
covers both.

### A.9 New invariants and mutation targets

**Contract invariants** (added to `ExecutorInvariant.t.sol`, the handler creates watch
rules against a mock ERC-721):
- I8: no stored rule has kind 3 or 4 with an action other than `NOTIFY`.
- I9: callbacks for watch rules never change any token balance (covered by "refusals move
  no tokens" + conservation once the handler fires `onWatch`).
- I10: `onTrigger` for a watch rule and `onWatch` for a money rule emit
  `RuleRefused(WRONG_ENTRY)` and change nothing but `usedTriggerKey`.
- I11: `getRule` returns every `RuleInput` field exactly as given (property test; replaces
  the log half of R01 for deployment 3).
- Engine (new unit/fuzz test, the engine has no invariant suite): a log is forwarded only
  along the path its shape selects; after any sequence of register/unregister/drop, every
  `_locations` entry points at a ref of the same kind.

**Core invariants:** a watch trigger only ever verifies with `notify`; a watched contract
is always verbatim in the text; a watch summary never contains a per-run, per-day or
approval sentence.

**Mutants** (append to `contracts/script/mutants.txt`; D43 noted the engine was never in
the list, so this is the first time):

| ID | File | Mutant | Killed by |
|---|---|---|---|
| W01 | EngineRuleSet | `_unregister` ternary back to `== TOKEN_RECEIVED` | unregister NFT rule, then a schedule still fires |
| W02 | AlkawariEngine | NFT path accepts `opCode == 3` | ERC-20 Transfer from owner forwards to an NFT rule |
| W03 | AlkawariEngine | approval path accepts `opCode == 4` | ERC-721 Approval forwards to an approval rule |
| W04 | AlkawariEngine | watch path keys on `topic2` | owner's NFT leaving is not forwarded |
| W05 | AlkawariEngine | approval `value == 0` forwarded | revoke produces an alert |
| W06 | AlkawariEngine | `>=` → `>` on approval threshold | approval of exactly X not forwarded |
| W07 | ExecutorChecks | drop `AlertOnlyTrigger` | create NFT + SEND_FIXED succeeds |
| W08 | ExecutorChecks | drop same-chain check | cross-chain NFT rule created |
| W09 | ExecutorChecks | drop the `0xffffffff` probe | contract answering `true` to everything accepted |
| W10 | ExecutorChecks | invert the ERC-721 result | real mock NFT refused |
| W11 | AlkawariExecutor | drop `WRONG_ENTRY` in `onWatch` | money rule gets a `Watched` event |
| W12 | AlkawariExecutor | drop `usedTriggerKey` write in watch path | replayed watch alert emitted twice |
| W13 | ExecutorRuleBook | per-owner watch cap off by one | fifth watch rule accepted |
| W14 | ExecutorRuleBook | `cancelRule` doesn't decrement watch count | owner locked out after cancel |
| W15 | ExecutorRuleBook | `getRule` returns `createdAt` in `everySeconds` | I11 property test |

C15's score is then re-stated over the longer list; it is not claimed until run.

### A.10 `getRule` with every field

```
struct RuleView {
    // stored rule, unchanged
    address owner; uint8 triggerKind; uint8 actionKind; bool paused; bool cancelled;
    uint16 percentBps; uint32 maxRuns; address actionToken; uint64 expiresAt; uint32 runs;
    address recipient; uint64 dayIndex; uint256 amount; uint256 perRun; uint256 perDay;
    uint256 spentInDay; bytes32 subscriptionKey;
    // trigger, until now only in RuleCreated
    uint256 triggerChainId; address triggerContract; uint256 minAmount;
    uint64 everySeconds; uint64 firstRunAt;
    // provenance
    uint64 createdAt; uint64 createdBlock;
}
function getRule(uint256 ruleId_) external view returns (RuleView memory);
```
`firstRunAt` is computed (`createdAt + everySeconds` for schedules, else 0), so it isn't
stored. The selector `getRule(uint256)` is unchanged but the return shape is not: the app
picks the ABI by the deployment's `abi` tag, never by trial decoding. The read-back no
longer needs the creation receipt to decode, so a receipt can be rebuilt in any browser
from `getRule` alone (the signed summary text still lives only in the signing browser).
`createdBlock` lets the rule page start its scan without `?from=`.

### A.11 `replaceRule`: one-transaction change

```
function replaceRule(uint256 oldRuleId_, RuleInput calldata input_)
    external returns (uint256 newRuleId_);
event RuleReplaced(uint256 indexed oldRuleId, uint256 indexed newRuleId, uint256 carriedSpend);
```
- Caller must own the old rule; old rule not cancelled (`NotRuleOwner`,
  `RuleIsCancelled`). Expired or exhausted old rules may be replaced by their owner.
- Order inside: cancel old (state, counters, `RuleCancelled`), then the full
  `createRule` checks on `input_`, then store. Capacity is freed before it is reserved, so
  a full subscription still fits its own replacement.
- Carry-over: if both are money rules on the same `actionToken` and the old rule's
  `dayIndex == block.timestamp / 1 days`, the new rule starts with `dayIndex = today` and
  `spentInDay = old.spentInDay`. A new per-day cap below today's spend simply refuses
  `DAILY_CAP` until 00:00 UTC. Runs are not carried (D40's note "the run count starts at
  0" stays true).
- `RuleCancelled(old)` is emitted before `RuleCreated(new)`, so the engine processes the
  unregister first, in the same origin tx. If the old rule was the only ref of its key,
  the engine unsubscribes and resubscribes the same filter in two consecutive reactions:
  untested live.
- Cross-executor changes (rule moves from Base to Unichain) stay on the D40 two-step
  flow; `replaceRule` is per executor.
- It closes D40's cap carry-over gap on chain and the cancel/create gap, for same-executor
  changes. The approval step stays separate when the new budget exceeds the allowance.

**Worth adding now? No, unless ahead of schedule.** The contract part is about 3 hours
with tests and 6 mutants; the app part (a second signing path in `ChangeSigning`,
`eth_simulateV1` for one call, "Start tomorrow" becoming unnecessary for same-executor
changes) is another 3. D40 already handles the gap in the app and says so in
THREAT_MODEL. It is the first thing to cut (§D). One cost of leaving it out: adding it
later means deployment 4. Decision rule: build the contract function only if the A.3–A.10
contract work is green (tests, mutants, invariants) with at least 2 hours before the
deploy freeze (§D); wire the app only after the live proofs. Otherwise ROADMAP.

---

## B. Telegram notifier

### B.1 Shape

A separate package, `packages/notifier`, run by the user with their own bot and their own
wallet address. **No private key, no shared database, nothing on our server** (invariant
6 holds: the notifier is not on a rule's execution path either; it only reads).

Configuration (env, never committed): `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` (written by
`link`), `WATCH_OWNER` (an address), optional RPC URLs. Executors, proxies and token
decimals come from `contracts/addresses.json` and core's registry.

Each pass, per action chain (Base Sepolia, Unichain Sepolia):
1. `RuleCreated` filtered by `owner` (topic2) → the owner's rule IDs, kept in state.
2. `Watched`, `Alert`, `RuleExecuted`, `RuleRefused` filtered by executor address and
   topic1 ∈ those IDs.
3. The proxy's `CallbackFailure(address indexed target, bytes payload)` filtered by
   `target = executor`; decode the payload as `onTrigger` or `onWatch`, keep the owner's
   rules.
4. Read up to `latest − 2` blocks; chunk sizes as the app (200 Base, 1,000 Unichain, D38).
5. For `RuleExecuted`, read `getRule` once for recipient and token.

Messages are plain text built by code (no `parse_mode`, no model text):
- `Alkawari rule 3 on Base Sepolia: NFT #42 from 0xAbc…1234 left your wallet to
  0xDef…5678. Transaction: https://sepolia.basescan.org/tx/0x…`
- `Alkawari rule 4 on Base Sepolia: you approved 0xSpender… to spend unlimited USDC.`
- `Alkawari rule 1 on Base Sepolia sent 1 USDC to 0xA1dd…1D4b.`
- `Alkawari rule 1 on Base Sepolia refused a run: DAILY_CAP (the per-day limit is reached). Nothing moved.`
- `Alkawari rule 1 on Base Sepolia: the callback failed at the proxy (CallbackFailure). Nothing moved.`
Amounts with `formatUnits` and the registry's decimals, reasons by `RefusalReason` name,
explorer links from viem's chain definitions. Links only ever point at the two explorers;
the notifier never sends any other URL, so a message asking the user to click elsewhere
is not ours (said in the README).

### B.2 Where it runs

| | Local process | Free always-on host | Scheduled GitHub Action |
|---|---|---|---|
| Latency after the alert tx | poll interval: ~5–10 s | ~10 s (process) or ~1 min (cron-style platform) | schedule minimum 5 min; GitHub documents that scheduled runs can be delayed at busy times; expect 5–20 min plus ~30 s job start |
| Reliability | only while the machine is on and online | depends on the provider; free tiers sleep idle processes or change terms | runs while every machine of ours is off; runs can be delayed or skipped; scheduled workflows in a public repo are disabled after 60 days without activity |
| State for dedup | a local file | provider disk or KV | `actions/cache` per run (restore by prefix) |
| Cost | none | none on paper; most always-on free tiers now ask for a card | free on public repos; on a private repo each run bills at least 1 minute, so every 5 min ≈ 8,600 min/month, over the 2,000 free; every 30 min fits |
| Setup for a non-developer | Node 24, a terminal | an account, a deploy | fork, three repo secrets, enable Actions |

Free-tier facts in the middle column are **from memory, not checked today**: Render's free
web services sleep after inactivity and background workers aren't free; Fly.io dropped
free allowances for new organisations; Oracle Cloud's Always Free VM and Google Cloud's
e2-micro are always on but need a card; Cloudflare Workers' free plan has cron triggers
and KV. Check on the day before relying on any of them. The GitHub Actions figures are
also from memory of GitHub's documentation; check them too.

**Recommendation.** Build it as a local process first: it is what the live proofs use
(seconds of latency, a message that can be filmed arriving). Ship the scheduled GitHub
Action as the host: no extra account, no card, free on a public repo, runs with our
laptops off. Its latency (minutes) is acceptable for alerts that report what already
happened; a drainer acting within seconds is not stopped by any notifier. The host is
the notifier part to cut first (§D).

### B.3 Linking the chat

1. The user creates a bot with @BotFather and puts the token in `TELEGRAM_BOT_TOKEN`.
2. `npm run notifier -- link` prints a one-time 6-digit code and waits up to 5 minutes.
3. The user sends that code to their bot. The notifier reads `getUpdates`, takes the chat
   whose message equals the code, writes its `chat.id` to `TELEGRAM_CHAT_ID` (local) or
   prints it for the repo secret (Actions), and replies "Linked. Alkawari alerts for
   0x… will arrive here."
4. Afterwards the notifier only ever sends to that chat ID and ignores every other chat.
The code stops a stranger who finds the bot's name from linking their own chat first.

### B.4 Never twice after a restart

- Event key: `chainId:txHash:logIndex`. State: `{ cursor[chainId]: last block fully
  processed, sent: keys newer than cursor − 2,000 blocks }`, in a JSON file written by
  rename (atomic).
- Per event: skip if the key is in `sent`; `sendMessage`; on Telegram's `ok: true`,
  add the key and write state; after the whole range, advance the cursor and write
  state.
- That is **at-least-once**: a crash between Telegram's reply and the state write sends
  that one message again. At-most-once (write first) could lose a security alert; a rare
  duplicate is the better failure. Said in the README.
- First run starts at the latest block (no history flood) unless `--from-block` is given.
- Actions: the state file is restored from the newest cache entry (`restore-keys`
  prefix) and saved under a new key each run; `concurrency` stops two runs overlapping.
  If the cache is missing (evicted after 7 days unused), the run starts at
  `latest − 3 × schedule interval` and may resend events inside that window once.
- Telegram 429 (`retry_after`): wait and retry that message; the cursor doesn't move past
  an unsent event.

### B.5 A leaked bot token

Exposes: anyone with it can **send messages as the bot** to the linked chat (phishing from
a name the user trusts, e.g. "click to revoke"), read and steal incoming updates
(`getUpdates`, or `setWebhook` to take them over, which silently stops our notifier's
link step and makes later `getUpdates` calls fail), and learn the chat ID. It does not
expose the user's Telegram account, other chats, the wallet or any funds: the notifier has
no key and the wallet address is public anyway. Response: @BotFather `/revoke`, new token,
re-link. Prevention: the token lives only in env or repo secrets; the gate's secret scan
gains the Telegram token pattern (`\d{8,10}:[A-Za-z0-9_-]{35}`) over `evidence/` and the
build output. The notifier's evidence file (C.5) stores Telegram's `message_id` and a
SHA-256 of the chat ID, never the token or the chat ID itself.

### B.6 Notifier health on /status

Our server can't see a notifier on the user's machine, by design. What it can see is our
own DEMO notifier if it runs as a GitHub Action in the public repo:
- Check `notifier`: `GET https://api.github.com/repos/<owner>/<repo>/actions/workflows/notifier.yml/runs?per_page=1&event=schedule`,
  no token (60 requests/hour per IP, so cache this check 5 minutes, not the page's 30 s).
- Green: latest run `conclusion: success`, started within 20 minutes. Amber: in progress,
  or last success 20 min – 2 h ago ("GitHub delays scheduled runs"). Red: latest run
  failed, or nothing for 2 h, or the API unreadable ("not checked", never a guess).
- Value says "DEMO notifier (ours), last run <time>"; the reason says it shows our
  notifier, not yours.
- Plus `last-alert`: the newest `Watched`/`Alert` on either executor and its age, read
  with the existing scanner. That is the on-chain half of every user's notifier.
If the Action host is cut, drop the `notifier` check rather than show a permanent amber,
keep `last-alert`, and LIMITS.md says notifier health is not visible to the server.

---

## C. Deployment 3

### C.1 Balances read today (06:48 UTC)

| Account | Lasna | Base Sepolia | Unichain Sepolia |
|---|---|---|---|
| Deployer `0x2b40…f234` | 1.636416 lREACT | 0.009560 ETH, 10 USDC | 0.007998 ETH, 12 USDC |
| Payer `0x34B3…44A8` | — | 0.000198 ETH, 2 USDC | not read |
| Preview `0x3b65…5084` | — | 0.0005 ETH, 5 USDC | 0.0005 ETH, 5 USDC |
| Engine 2 `0xb7a3…e372` | 0.118854 lREACT, debt 0 | | |
| Executor 2 | | 0.0000947 ETH (≈69 callbacks at the measured max) | 0.000999 ETH |
| Gas price | 100 gwei (deploy receipts) | 0.006 gwei | 0.0015 gwei |

Deployment 2 rules today (`getRule`): Base rule 1 active (send 1 USDC to `0xA1dd…1D4b`,
2 USDC/day), Unichain rule 1 active (cross-chain, same trigger), Unichain rule 2 cancelled.

### C.2 Cost, from deployment 2's receipts plus an estimate

The contracts are unchanged since deployment 2 (D45), so deployment 2's receipts are the
dry run of the current code. The untracked `contracts/broadcast/Deploy.s.sol/5318007/dry-run/`
from that time estimated a 2,737,763 gas limit for the engine. Deployment 3's code is
larger; add 20% (estimate) and **re-run each step as a dry run (no `--broadcast`) on the
new code before broadcasting it**, recording the numbers in REALITY_SPIKES.

| Step | Chain | Deployment 2 gas used | Deployment 2 cost | Deployment 3 estimate |
|---|---|---|---|---|
| `deployEngine` | Lasna | 2,105,972 | 0.2106 lREACT + 0.3 fund | ~2.5M gas ≈ 0.25 lREACT + **0.5 fund** |
| `deployExecutor` | Base | 2,194,563 | 0.0000132 ETH + L1 0.0000003 + 0.0001 fund | ~2.7M gas ≈ 0.00002 ETH + **0.0005 fund** |
| `deployExecutor` | Unichain | 2,219,118 | 0.0000011 ETH + L1 0.0000006 + 0.001 fund | ~2.7M gas ≈ 0.000005 ETH + **0.0005 fund** |
| `addExecutor` ×2 | Lasna | 70,373 each | 0.0070 lREACT each | 0.014 lREACT |
| DEMO ERC-721 deploy + 2 mints | Base | — | — | ~1.5M gas ≈ 0.00001 ETH |
| proofs (≈ 20 reactions: creates, triggers, cancels) | Lasna | | ≈0.013 each | ≈0.26 lREACT, from the engine's fund |

Totals: **≈0.77 lREACT** from the deployer (1.636 → ≈0.87 left); ≈0.0011 ETH on Base and
≈0.0006 ETH on Unichain. **No faucet is needed.** Engine 3 ends the proofs with about
0.24 lREACT (green above 0.05, `thresholds.ts`). Optional buffer: 0.01 Sepolia ETH to the
Ethereum Sepolia faucet contract returns 1 lREACT (used 2026-11-27). The **payer** holds
exactly 2 USDC, which is exactly the 3 × 0.5 + 0.5 the leash and cross-chain runs need:
send it 2 more from the deployer, or use Circle's faucet.

### C.3 Order

0. Gate green from a clean clone; fork tests pass on Base Sepolia (real USDC `Approval`
   path; DEMO NFT `Transfer` shape; `onWatch` gas).
1. Dry run all of 2–6 on the new code; compare with C.2.
2. Lasna: `deployEngine(0.5 lREACT)`.
3. Base Sepolia: `deployExecutor(proxy, engine3, USDC, 6, 0.0005 ETH)`.
4. Unichain Sepolia: `deployExecutor(…, 0.0005 ETH)`.
5. Lasna: `addExecutor(84532, exec3B)`, `addExecutor(1301, exec3U)`; read
   `executorCount == 2`.
6. Base Sepolia: deploy `DemoNft` (labelled DEMO in its name and symbol), mint #1 and #2
   to the deployer.
7. `addresses.json` and the registry (C.4); commit with the deploy txs in the body.
8. `scripts/verify.sh` (Sourcify) for engine 3 and both executors (and the DEMO NFT).
9. Preview wallet approvals (C.3a).
10. Cancel deployment 2's Base rule 1 and Unichain rule 1 (decision 1, C.6).
11. Live proofs (C.5), evidence scripts, CLAIMS, `/proof`, judge audit.
12. Withdraw engine 2 (C.6).

**C.3a Preview wallet.** From `0x3b65…5084` (the user holds its key): `approve(exec3B,
5 USDC)` on Base Sepolia and `approve(exec3U, 5 USDC)` on Unichain Sepolia, its full
balance on each. That makes the home page show "holds 5 USDC, executor approved for
5 USDC", which is what the judge audit's last failure was (`evidence/judge-audit-
2026-12-03T05-28-11Z.json`: "the DEMO preview wallet holds no USDC or has no approval").
The pre-flight `eth_call` of `createRule` doesn't need an allowance; the approval only
makes the preview a funded, approved wallet. ≈50k gas each; it has 0.0005 ETH per chain.

### C.4 Files to update

- `contracts/addresses.json`: top level = deployment 3 (engine, executors, USDC,
  proxies, deploy blocks, `"deployment": 3`, `"abi": "v3"`, DEMO NFT on 84532). Deployment
  2 moves into `retired` as `{ label: "second deployment", retiredOn, supersededBy:
  "D47", reason: "watch triggers need a new engine and executors", abi: "v2", engine,
  both executors, deploy blocks }`. The first deployment's entry stays.
- `packages/core/src/registry.ts`: parse `retired` with Zod (today it is ignored), so the
  app can read deployment 2's rules with the v2 ABI.
- `contracts/.env`: `ENGINE`, `EXECUTOR`, `UNI_EXECUTOR` → deployment 3; keep
  `ENGINE_D2`, `EXECUTOR_D2`, `UNI_EXECUTOR_D2`; add `DEMO_NFT`.
- **Rule URLs.** `/rule/<chainId>/<ruleId>` is not deployment-scoped and rule IDs restart
  at 1 on the new executors, so `/rule/1301/2` (the judge audit's receipt, `/proof` links)
  would show deployment 3's rule 2. Add `?deployment=2` (default: current), and store the
  executor address with every new entry in "My rules" and signed receipts; entries without
  one were all created on deployment 2.
- `/status`: deployment 3's engine and executors; a single "deployment 2 engine
  (retired)" line until its withdraw; the notifier and last-alert checks.
- `evidence/callback-cost.json`: per executor; re-run `scripts/measure-callback-cost.ts`
  after the proofs.
- `scripts/build-proof.ts`, `/proof`: new REALITY_SPIKES sections; deployment 2 sections
  stay.
- Judge audit: `RECEIPT_PATH` → a deployment 3 rule; keep one deployment 2 receipt with
  `?deployment=2` (it exercises the legacy decoder); watch for the notifier check.
- README: deployment table with both, claims only from CLAIMS PROVEN rows (the gate
  checks). LIMITS.md: watch triggers are same-chain, NFT checks are the contract's own
  claim, approval alerts miss Permit2 and signed-but-unsubmitted permits, the notifier is
  self-run with at-least-once delivery. DEPLOY.md: notifier section.
- THREAT_MODEL: A11 (spam logs on watched contracts), A12 (leaked bot token), invariant 3
  extension.

### C.5 Live proofs to repeat or add

| Proof | How | Claim |
|---|---|---|
| Leash run with `DAILY_CAP` | deployment 3 Base rule: send 1 USDC per 0.5 USDC received, 2/day; payer sends 3 × 0.5 → 2 `RuleExecuted`, 1 `RuleRefused(8)` | C8–C10 re-evidenced on deployment 3 |
| Cross-chain run | one Base payment → Unichain rule pays | C12 on deployment 3 |
| NFT alert | deployer transfers DEMO NFT #1 → `Watched` with `to` and tokenId 1 | new C22 |
| Approval alert | deployer `approve(PAYER, 3 USDC)` with threshold 2 → `Watched`; then `approve(PAYER, 1)` → no forward | new C23 |
| Alert-only refused on chain | `createRule(NFT_SENT, SEND_FIXED)` reverts `AlertOnlyTrigger` (local test + one simulated call against the live executor) | new C24 (local) |
| Change by sentence | the D40 flow on a deployment 3 rule (or `replaceRule` if built) | first signed live change |
| Telegram delivery | notifier running locally during the alert proofs writes `evidence/notifier-run-<time>.json` (event key, Telegram `message_id`, sent time, chat ID hash) | new C25 |
| Judge audit | `npm run judge:audit -- <url>` after all of the above; commit the file, failed runs included | — |

Each proof gets a REALITY_SPIKES section, and `scripts/latency.ts` gains the alert runs
(trigger → `Watched`). Cancelling deployment 2's rules (C.6) also gives C13's missing
half: the shared key `0x7c9d0af4…d266` closing across two executors live.

### C.6 Keeping deployment 2, and engine 2's lREACT

- Deployment 2 stays in `addresses.json` `retired`, in REALITY_SPIKES ("Second
  deployment: retired <date>, superseded by D47"), and its proofs in `/proof` and CLAIMS
  are unchanged: transactions don't go away.
- Before deployment 3's proofs, the deployer cancels Base rule 1 and Unichain rule 1 of
  deployment 2 (decision 1). Otherwise every proof payment to the deployer runs them too
  and pays `0xA1dd…1D4b` under deployment 2's caps. Cancelling emits `RuleCancelled`;
  engine 2 unregisters both (2 reactions, ≈0.026 lREACT from its 0.1189) and closes the
  shared subscription. Alternative: a fresh owner wallet for deployment 3's proofs.
- **Withdraw engine 2's lREACT only after deployment 3's proofs are committed** (CLAIMS
  rows, REALITY_SPIKES, `/proof` rebuilt). `withdraw(deployer, balance)` (D14) leaves it
  unable to pay reactions, so any deployment 2 rule still registered stops firing; after
  the cancels there are none. Record the withdraw tx in REALITY_SPIKES.

---

## D. Risks, cuts and time

### D.1 Estimates (hours of focused work, not wall clock)

| Piece | Estimate |
|---|---|
| Engine: dispatch, kinds, keys, `_unregister` fix, tests | 3–4 |
| Executor: kinds, ERC-165, `onWatch`, watch cap, `getRule` view, tests, fork test | 4–5 |
| Mutants W01–W15 + invariant handler + deep run (the deep run alone took 23 min, D44) | 2 |
| `replaceRule` (contract + tests + 6 mutants) | 3 |
| `replaceRule` app wiring | 3 |
| Core: schema, verifier codes, renderer, read-back v3 + legacy, fixture regen, parity | 5–6 |
| Planner prompt + dev-watch set + re-run B5 and B3a | 2 (+ run time) |
| App: status events, `onWatch` failures, deployment-scoped URLs, receipt, pre-flight errors, /break ablation | 4–5 |
| Notifier, local (link, poll, dedup, templates, tests) | 4–5 |
| Notifier host (Action + cache) + /status check | 2 |
| Deploy, verify, addresses, preview approvals, cancel deployment 2 rules | 2 |
| Live proofs, evidence scripts, CLAIMS, `/proof`, judge audit | 4 |
| Docs: DECISIONS (D47+), THREAT_MODEL, LIMITS, README, DEPLOY | 2 |
| **Total without `replaceRule`** | **≈ 34–39** |
| **Total with `replaceRule`** | **≈ 40–45** |

Against about 53 hours of wall clock that includes sleep, everything does not fit,
and even the total without `replaceRule` leaves no room for a failed proof. The plan
has to cut.

### D.2 Cut order

1. **`replaceRule`**, both parts (−6 h). ROADMAP with A.11 as the design.
2. **Notifier host** (−2 h): local notifier only; /status keeps `last-alert` and drops
   `notifier`.
3. **NFT trigger** (−5 to −6 h across contract, core, app, proofs). Keep the approval
   trigger: it needs no ERC-165, no DEMO NFT, no new address source (invariant 3 stays as
   it is), and the token is already allowlisted.
4. Re-running B5/B3a: never cut silently. If skipped, CLAIMS says runs 001–004 used the
   previous prompt and the app now sends another.

With cuts 1–2 the remaining work is ≈ 32–37 h; with 1–3, ≈ 26–32 h.

### D.3 Checkpoints (UTC)

- **Dec 3, 20:00**: contract work (A.3–A.10) green: tests, gas report, mutants. If not,
  take cut 3.
- **Dec 4, 08:00**: core, app and notifier (local) green; gate green from a clean clone.
- **Dec 4, 12:00 — deploy freeze.** Deployment 3 on chain by then, or not at all. If it
  slips, submit on deployment 2 as it stands and list deployment 3 as not built (ROADMAP).
- **Dec 4, 12:00 → Dec 5, 06:00**: proofs, evidence, CLAIMS, docs, judge audit.
- **Dec 5, 06:00 → 12:00**: buffer, final gate, submit.

### D.4 Risks

- **Redeploying 30 hours before the deadline.** Deployment 2 and its proofs are the
  fallback. Keep the switch to deployment 3 in one commit (`addresses.json` and the
  registry), so reverting it puts the app back on deployment 2.
- **Prompt change moves benchmark numbers.** See A.8; re-run or say so.
- **Engine unsubscribe-then-resubscribe of the same filter** (only `replaceRule`, or a
  cancel and create of the same owner's only received rule): untested live.
- **Double delivery of one log to two subscriptions**: argued impossible (A.2), not
  observed live.
- **ERC-165 is a claim, not a check of behaviour** (A.4); alert-only bounds the damage.
- **Approval alerts miss** Permit2 allowances (Permit2 emits its own `Approval` on the
  Permit2 contract), signed permits not yet submitted, and allowances spent later (USDC's
  `transferFrom` emits no `Approval`, checked above). NFT alerts miss
  `setApprovalForAll`, the usual NFT drainer step; they see the transfer that follows.
- **GitHub Actions schedule** can lag or skip; the host is cut first anyway.
- **Public RPC limits** during proofs and in the notifier (Base Sepolia 200-block log
  ranges). Use the deployer's own RPC from `contracts/.env` for proofs.
