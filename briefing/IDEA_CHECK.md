# IDEA_CHECK

Date: 2026-11-26
Name: **Alkawari**, Hausa for "promise" (also "reliability"); *cika alƙawari* = to
keep a promise. A rule is a standing promise you make once; the chain keeps it.
Pronounced al-ka-WA-ri. No crypto/app product of that name found on 2026-11-26
(not exhaustive): check the domain, GitHub org and X handle before the video.

## Hook
**"Make a promise once. The chain keeps it."**
Mechanism line: "The AI proposes, code decides, the chain enforces."
Live moment: a judge types their own automation, signs once, triggers it, and
watches a reactive callback land; then tries to make it overspend and watches the
chain refuse.

## Who, the job, how they cope today, where it fails
- **Ada, a freelance designer in Lagos paid in USDC on Base.** Each payment she
  moves 20% to a savings address and pays a fixed rent amount on the 1st from
  her Unichain wallet. Today: she does it by hand from her phone, or forgets; a
  bot would need a hot key on a server she doesn't run. Cost: missed savings,
  late rent, or a leaked key.
- **A small DAO's treasurer** who wants "if the ops wallet drops under 200 USDC,
  top it up 300 from the treasury, at most once a day." Today: Discord reminders
  and a multisig ritual. Fails on weekends.
- **Anyone watching a price** ("tell me on-chain when ETH crosses 4,000"), the
  brief's own example of an alert.
They all could use a Reactive contract, but none of them will write Solidity.
Today's Track 2 entries each ship *one* such automation, fixed in code.

## Hard core
1. **A reactive rule engine** on Reactive Network that subscribes at runtime: a
   rule created by one user transaction on the action chain emits an event, the
   engine sees it, subscribes to that rule's trigger on another chain, keeps
   reference counts so shared subscriptions are created and removed correctly,
   filters in `react()` (equality-only subscriptions mean thresholds live in
   code), runs schedules from one shared CRON subscription with timestamp checks,
   and routes callbacks to executors on two chains, all inside a 900k-gas bound.
2. **An on-chain leash**: the executor re-checks every callback against the rule
   (owner, fixed recipient, per-run cap, rolling 24 h cap by timestamp, max runs,
   expiry, pause, replay key) and records named outcomes on-chain.
3. **A plan verifier** (pure TypeScript core): strict schema, token resolution by
   exact single match from a pinned list, recipient addresses must appear verbatim
   in what the user typed, block compatibility, loop detection (the action would
   re-fire its own trigger), unit conversion with decimals read from chain, and
   product maxima. First failure returns a named code.
4. **A deterministic summary renderer**: the sentence the user signs is generated
   from the verified plan by code, never by the model.

## Thin-wrapper test
Delete the model call: Alkawari still works in **form mode** (pick trigger, action,
limits). Engine, leash, verifier, renderer and evidence scripts all remain. The
model is the front door, not the house.

## Sponsor deletion test
| Sponsor | Removed → what breaks | On critical path? |
|---|---|---|
| Reactive Network | Nothing triggers. Without it we'd need a keeper server with hot keys watching two chains forever, which is the thing the product removes. | Yes |
| Groq (LLM) | Sentence mode stops; form mode still works. | No (by design) |

## Boundary
AI proposes: a structured plan (trigger, action, limits) or a refusal with a reason.
Code decides: whether the plan is valid, what tokens and amounts it means, which
addresses are allowed, what the user sees and signs, and, on-chain, whether each
run may move money.
**The model never**: writes or edits Solidity; supplies a token address; supplies a
recipient address the user didn't type or save; sets a limit above the product
maximum; writes the text the user approves; signs or sends a transaction; is
called during rule execution (rules run with our servers off).

## The loop
Describe → plan → verify (or named refusal) → code-rendered summary → user signs
`approve` + `createRule` → engine subscribes (reactive tx) → trigger event →
engine `react()` → callback → executor re-checks → executed or refused (named, on
chain) → user sees history → **user pauses or deletes the rule and the engine
unsubscribes** (the step others skip: taking authority back), plus the "AI was
wrong" path: refusal shown with reason, nothing deployed.

## What we deliberately do not claim
- No bridging. "Cross-chain" means the trigger is on one chain and the action uses
  funds already on another.
- Not general automation: exactly the six blocks in PRD §5. Anything else is refused.
- No claim the model is accurate in general; only measured results on the published
  benchmark.
- No real-user adoption claim. Mainnet rules (P1) are run by our own wallets with
  our own small funds, and we say so.
- Not audited. Testnet sandbox for judges; mainnet amounts capped low.

## Rubric → proof map
| Criterion | How the idea answers it | Proof a judge can open |
|---|---|---|
| Execution | Every demo rule produces origin → reactive → callback | `evidence/loops.csv`, Reactscan links, README §Proof |
| Integration | Engine does runtime subscription, filtering, scheduling and routing; deleting Reactive deletes the product | `contracts/src/AlkawariEngine.sol`, IDEA_CHECK sponsor test, `react()` tests |
| Usefulness | Anyone can create a working automation from a sentence and leave it running | live app, judge sandbox, mainnet rules (P1) |
| Craft | Gate from clean clone, behaviour-named tests, honest README | `npm run gate`, `evidence/`, CLAIMS.md |

## Consent / third-party handling
Users act only on their own wallets; funds move only by their own ERC-20 allowance to
recipients fixed in rules they signed. Benchmark prompts quoted from other entrants'
public READMEs are cited with links, used respectfully, and never framed as
criticism. Judges' typed prompts are logged as text only (no wallet addresses) and
only if they tick "log my prompt for the benchmark".

## Verdict
**Go**, with scope held to six blocks and the leash demo as the centrepiece.
