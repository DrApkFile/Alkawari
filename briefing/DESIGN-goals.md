# Income to goals

## Product and scope

A wallet owner writes an ordered payment plan, reviews a summary rendered by code, approves a bounded token allowance and creates the plan. A payment on a supported origin chain or a time interval wakes the existing Omni engine. The goals executor pays due priority bills first, then funds savings targets, subject to the wallet's shared budget and protected balance. Funds stay in the owner's wallet until a callback settles.

The first release is USDC on the existing testnet networks. A new executor pair and a separately funded instance of `AlkawariEngine` keep historical deployment 3 untouched. Existing payment promises and watch rules continue to use their current contracts. Cross-chain triggers spend USDC already on the action chain; they do not bridge money.

## Exact execution semantics

- A plan contains at most four ordered entries. Recurring bills come before savings goals. The list order is payment priority, not parallel dispatch order.
- Priority applies within one plan. Separate plans compete for shared daily funds in callback execution order; there is no global bill ordering across plans. Review text states this before signing.
- A recurring bill has a fixed amount and a positive interval in whole days. Its first payment is eligible immediately. Later periods are measured from plan creation using `block.timestamp`; these are exact day intervals, not calendar months. Missed periods do not accumulate arrears. A bill is paid in full or not paid in that trigger.
- A savings goal has a fixed lifetime target and no repeat interval. A payment is clamped to its unpaid target. It can be funded gradually and is skipped once completed. A plan containing only completed savings goals closes its subscription through the normal cancellation event.
- When a due bill cannot be paid in full, lower-priority entries receive nothing in that trigger. Earlier entries may already have an allocation in the same transaction; the run reports the actual total and the stopping reason. A zero-allocation outcome is a named refusal. A savings goal consumes the available allocation before a lower-priority goal.
- A payment trigger allocates no more than its observed USDC amount. A schedule uses the reviewed per-trigger amount. Both paths also obey the plan's daily cap, remaining shared daily budget, allowance and available balance above the reserve.
- Shared daily spending is keyed by owner and the executor's pinned token. All plans on that executor contribute to the same UTC-day counter. Creating or cancelling plans, changing a budget and pausing never erase spending already charged that day. Budget reduction below spent blocks more payments until a reset or a higher authorized budget.
- The protected balance applies at settlement. If a debit would cross the floor, allocation is reduced or refused. It does not lock the wallet against direct spending, other spenders or another chain. The UI states that boundary and identifies the executor.
- The first plan may establish the reviewed shared policy. Later plans must match its current budget, reserve and version. Changing those values is a separate owner-authorized policy transaction, preserves spent counters and increments its version. A globally paused policy stays paused when a new plan is created.
- Each callback authenticates both the service provider and the engine. Its trigger key is consumed before allocation. A failed or refused trigger is not automatically retried. Token transfers and all allocation counters run in an isolated self-call: if a selected transfer fails, all transfers and counters from that allocation roll back while the outer callback records the failure and retains replay protection.
- A zero-allocation refusal emits both the standard `RuleRefused` event and the detailed `GoalRunRefused` event, using the same goals-scoped `GoalReason` code. Consumers identify the executor namespace before decoding reasons; the legacy promise reason dictionary is not the goals dictionary. The goals activity view suppresses the duplicate standard event.
- A reentrancy guard covers callbacks and owner mutations. Recipients are fixed at creation and cannot be zero, the action token, this executor or the paying wallet itself. A target must fund a separate recipient, rather than count self-transfers as saving. Expiry, schedule capacity, active subscription capacity and per-run limits remain bounded.

## Verifier and interface

The model extracts ordered bill/goal intentions into a strict schema. Wallet addresses, network contracts and policy settings never originate in model text. Recipients resolve through the existing deterministic address-book and verbatim-address rules. The user sets the per-trigger cap, per-plan cap, shared cap, protected balance and expiry in explicit controls. The verifier validates the complete candidate and the code renderer writes every approved term. Invalid or ambiguous model output remains a refusal.

The create call stores a SHA-256 commitment to that rendered summary. Read-back compares stored policy, trigger, ordered entries, targets, intervals, caps and commitment with the approved candidate. An exact hash binds the reviewed text to the owner's transaction; a copied file alone does not establish its author's identity.

The goals page shows actual progress, next bill periods, policy version, daily spending and protected balance from RPC reads. Empty, error, stale, unavailable-deployment and UNKNOWN transaction states are explicit. Existing generic funding controls can manage allowance and shared service credit after the new deployment is configured.

## Acceptance cases

G01 bills are ordered and due amounts must fit in full before savings receive money. G02 a final partial goal payment reaches but never exceeds its target. G03 separately created plans share the same daily budget. G04 direct balance changes and concurrent triggers cannot bypass the reserve or budget. G05 budget edits and cancel/create cannot reset today's spend. G06 bill periods roll on chain time without catch-up. G07 failed later transfers roll back earlier transfers and accounting. G08 proxy and engine guards, replay, owner authorization, pause, expiry and reentrancy hold. G09 the existing Omni engine registers and dispatches a goals plan and closes it when complete. G10 the verifier refuses ungrounded recipients and unsafe or inconsistent terms. G11 code-written review and chain read-back agree. G12 browser creation and recovery work at mobile width. G13 the maximum entry count fits the real callback gas budget, including native USDC behavior on local forks. G14 deployment and live proof are recorded only after real receipts exist.
