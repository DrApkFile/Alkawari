# Briefing: Alkawari (Reactive Omni Buildathon, Set It and Forget It)

Prepared 2026-11-26 with the research-and-coding skill. Load `CLAUDE.md` (repo root)
and the PRD section for your task at the start of every build session.

## Read order
1. `EVENT.md`: rules, deadline, judges, acceptance IDs, open questions
2. `LANDSCAPE.md`: neighbours, the gap, judge Q&A
3. `IDEA_CHECK.md`: hook, hard core, boundary, what we don't claim
4. `EVAL_DESIGN.md`: preregistered evaluation
5. `knowledge/`: Reactive Omni contracts, callbacks and fees, networks and addresses, LLM providers
6. `REALITY_SPIKES.md` → run before building
7. `FAILURE_MODES.md`
8. `PRD.md`: single source of truth (wire formats, blocks, verifier steps, build order)
9. `BUILD_CONTRACT.md`, `PROOF_PLAN.md`
Repo root: `CLAUDE.md`, `DECISIONS.md`, `CLAIMS.md`, `THREAT_MODEL.md`, `ROADMAP.md`.

## Research queue (phase 0) and status
| Item | Status |
|---|---|
| Event rules, judges, past winners | done (EVENT, LANDSCAPE) |
| Reactive Omni reactive/callback API, library source, fees, CRON | done from docs + cloned source; live behaviour pending spikes S1–S7 |
| Networks, proxies, faucet | done; Unichain Sepolia proxy conflict pending S2 |
| Groq / OpenRouter free tiers and structured output | done; strict mode reliability pending S8 |
| Uniswap V2 Sync (price_cross) | deferred to P1 |

## Phases skipped
None skipped. Phase 8–10 (build, records, pre-submit audit) happen during the build.

## Spike status (2026-11-27)
Confirmed live: S1 full loop, S3 subscribe inside `react()` (78,616 gas), S4 CRON
emitter + topic, S5 refuse-vs-revert billing, S7 unsubscribe. Partial: S6 (≈0.013
lREACT per reaction; ≈0.0000006 ETH per callback on Base Sepolia). Details and tx
hashes in `REALITY_SPIKES.md`.

## Not verified yet (do not rely on until spiked)
Deadline time (Q1), Unichain Sepolia proxy address (S2, needs Unichain ETH), Groq
strict mode for our schema (S8), OpenRouter challenger (S9), Reactive MCP (S10),
mainnet costs (S11).
