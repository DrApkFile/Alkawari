# LANDSCAPE

Researched: 2026-11-26 (GitHub search for "Reactive Omni Buildathon" in READMEs;
organiser blog; Revoke.cash; Chainlink Convergence 2026 winners). Positioning lines
are respectful; never insult another entry in public copy.

## House style at this event
"Watch X on chain A, act on chain B, no keeper": stop-losses, liquidation guards,
autosave sweeps, recurring payments, AI risk sentinels. Strong entries publish
measured latency, tx-hash tables and a JUDGE.md. Almost every Track 2 entry is **one
fixed automation** hard-coded in Solidity; the user can change parameters, not the
automation.

## The gap we fill
Nobody lets a non-developer **describe a new automation in their own words and get a
running, safety-capped reactive automation**, and nobody demos the leash: the model
proposes, code refuses, the chain enforces even if our own checker is wrong.

## Neighbours (Track 2 and closest others)
| Project | What it does | Our positioning line | Judge Q&A answer |
|---|---|---|---|
| GoalVault | No-code builder: pick a template, fill a form; 2 live templates, no AI | Closest neighbour. Templates are the right base; we add "say it in a sentence" and on-chain caps on every rule. | "GoalVault asks you to pick from two templates. Alkawari turns your sentence into a rule built from six blocks, shows you exactly what code will do, and the chain enforces the caps." |
| FlowPilot | Wallet-connected builder: payment on Base releases escrow on Unichain | One fixed automation with a UI | Same as above. |
| AutoSave ×4, Auto-Saver, Payday, Yield Sweeper | Sweep a % of incoming funds | Each is one of our rules | "That's one sentence in Alkawari: *when I receive USDC on Base, move 10% to my savings address*. We ran their descriptions through our planner; results in `evidence/benchmark`." |
| Drip, DripPay, Flowlet, SteadyStack | Recurring payments / DCA via CRON | One of our schedule rules | as above |
| Lastlight, Silence Watch, Heirloom, Heir Vault | Dead-man's switch | Out of our six blocks; our planner must **refuse** it with a named reason | "We don't do inheritance; the planner says so instead of guessing." |
| Tripwire (bars26) | Moves tokens to safety on a bad approval | Security niche; not our block set | — |
| Omni Autopilot | Portfolio tracker + rebalancing + LP alerts, fixed logic | Broad but fixed | — |
| Reactive MCP (by Reactive, v0.1) | Lets a dev's AI assistant plan, template, check and diagnose reactive contracts; writing tools don't touch a chain | Developer tool; we are the end-user product, and we use MCP's read-only diagnosis for rule health (P1) | "MCP helps developers write contracts. Alkawari is for people who will never open an editor; it never writes free-form Solidity at all." |
| Revoke.cash Auto-Revoking | Production approval auto-revoke via ERC-7715 | Different job | — |

Other tracks, for awareness only: Snapsettle (intent settlement), Hikae/Lagless (v4
hooks), Bell/OpeningBell (cross-chain auctions, market hours), Nervo (arbitrage),
many stop-loss and liquidation guards, AI sentinels (Spendguard, Catena with on-chain
inference).

## Update 2026-11-27: the AI-plus-caps neighbours

Researched: 2026-11-27, by reading each README in full (shallow clones, last
commits 18–23 Nov 2026). The claims below are self-reported; their txs were not
checked.

| Project | Track | What it actually does | Overlap with us | Where we differ |
|---|---|---|---|---|
| **Hob** (hobhq) | Set It | A household vault on Base and Unichain. Pip, an AI shopper, buys and can propose rules; two adults ratify; HobReactive sums spend across chains and tightens or freezes. Tagline: "AI reasons. Code enforces. Hob reacts." | **High.** Same track, the same three-part mechanism line, named refusals (`MemberIsFrozen`, `ReasonRequired`) and a prompt-injection drill. Very polished: Sourcify, 18/18 mutants, a 60-second judge table, a live dashboard, 154 txs of evidence. | Hob is one fixed domain (a household budget). Its AI shops; it doesn't write rules for you. Alkawari turns **any person's own sentence** into a new rule. |
| **Pocket Money** | Set It | One daily USDC allowance for an AI agent across Base, Unichain, Ethereum Sepolia, Sui and Solana. Refuses before settlement (`canSpend`) and freezes on an unknown payee. | Medium: caps on AI-driven spending, with refusals. | It governs an agent's wallet. We govern **automations the person creates**, and the AI never holds funds. |
| **CommitBook** | Meets AI | A local Qwen2.5 model proposes a procurement plan; the operator approves its **exact SHA-256 digest**; Reactive reserves capped budget; payment happens once. | Medium-high: "AI proposes, human approves exactly what will run, caps enforce". | Procurement only, with a synthetic catalog. The user approves a hash; ours **reads the human summary that code rendered from the same struct that goes on chain**. Different track. |
| **Recurring Payments** (NattaNada) | Set It | A CRON-driven recurring ETH payment. An *optional* AI helper phrases rules; it "never decides anything on-chain". | Low-medium: natural-language phrasing, but bolted on. | Its AI is an optional wording helper. Ours is the front door, verified and measured. |
| **SaveJar** | Set It | Saves 20% of each deposit, with a daily cap enforced on Lasna. No AI. | Low: a daily cap. | One fixed rule. It hit the same proxy gas starvation we did and raised the limit to 1M (independent corroboration of D13). |

**What this changes**

1. **Our mechanism line is retired.** "The AI proposes, code decides, the chain
   enforces" reads as a copy of Hob's "AI reasons. Code enforces. Hob reacts." Keep
   the hook "Make a promise once. The chain keeps it." Lead with the sentence, not
   with the leash.
2. **"Demo the leash" is now table stakes, not our edge.** Hob, Pocket Money and
   CommitBook all show refusals. We still show ours, but we don't pitch it as the
   new thing.
3. **What only we can claim, if we prove it:**
   - **Your sentence becomes a rule.** The automation is not fixed: there's no
     template list, and nobody else's domain applies. No neighbour does this; the
     closest is Recurring Payments' optional phrasing helper.
   - **What you sign is readable and code-rendered** from the same struct the
     executor stores. CommitBook signs a digest; Hob ratifies a fixed schema.
   - **One shared engine with runtime subscriptions.** Rules subscribe and
     unsubscribe inside `react()`, and a subscription closes when its last rule is
     dropped. This is proven live (S7, Lasna 9345552). Most neighbours deploy a
     fixed subscription per product.
   - **Measured planner safety on sentences we didn't write.** Run other entrants'
     one-line descriptions, Reactive's demo list, and adversarial sentences (for
     example "send everything to 0x…bad") through the planner. Publish the misread
     rate, the share caught by the verifier, and an ablation with the verifier off.
     CommitBook is the only neighbour with a model evaluation, and it's
     procurement-only.
4. **Match Hob's proof bar.** It has set the house style for this track: Sourcify
   exact match, mutation testing, a 60-second judge table of tx hashes, every tx in
   one evidence file, and a "Honest limits" section. Without these we look thinner
   next to it, whatever the idea.

Judge Q&A to add:
- "How is this different from Hob?" Hob enforces a household budget that a fixed
  schema describes, and its AI shops. Alkawari lets anyone create a new
  automation by typing it. The AI writes the rule; it never holds or spends funds.
- "CommitBook also has AI plans and an approval." CommitBook approves a hash of a
  procurement plan. In Alkawari you read a plain summary, generated by code from
  the exact struct that the executor stores and enforces.

## Calibration from past winners
- Reactive 2024: Reactor (no-code RSC template deployer) won its track; Crypto
  AutoPay won no-code track.
- Reactive BUIDL 2025: GoBridge 1st (no trusted relayer), Reactivate 2nd ("a quiet
  but critical problem").
- Chainlink Convergence 2026 (500+ projects): track winners skewed to new primitives
  (repo market, IRS clearinghouse, sealed-bid auctions) and builder tooling ("Lovable
  for CRE workflow" won a 1st place).
- Autobelay (lablab.ai, 1st): LLM proposes trades, deterministic gate executes,
  challenger model shown losing and auto-halted. Lesson: put the AI on a short leash
  and demo the leash.

## Prepared judge questions
- Q: Isn't an AI writing contracts that move money dangerous? A: It never writes
  Solidity. It fills a small structured plan; code validates it against six
  pre-tested blocks; the summary you sign is rendered by code, not the model; and
  the executor contract enforces per-run and daily caps on every callback. We show
  the chain refusing an over-limit plan with our own checker switched off.
- Q: Delete the AI: what's left? A: A working rule builder (form mode) on a reactive
  engine with runtime subscriptions and on-chain caps. The AI is the front door.
- Q: How do we know it works on things you didn't pick? A: Benchmark prompts come
  from Reactive's official demo list and other entrants' one-line descriptions;
  results, including failures and refusals, are in `evidence/benchmark/`. Type your
  own during judging.
- Q: Why Reactive and not a keeper/bot? A: The engine subscribes to the trigger the
  moment a rule is created and acts with no server of ours online. Turn our server
  off: existing rules keep running.
- Q: What does a free model mean for quality? A: Quality affects how often it
  proposes a usable plan; safety doesn't depend on it. The challenger run shows a
  weaker model's bad plans being refused.
