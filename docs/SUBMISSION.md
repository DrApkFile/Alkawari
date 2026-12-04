# Alkawari: DoraHacks submission text

Every number below matches a PROVEN row in `CLAIMS.md`, and `npm run check:claims`
checks this file. Replace the `<…>` placeholders before pasting.

---

## Name
Alkawari

## Tagline (one line)
Make a promise once. The chain keeps it.

## Track
Set It and Forget It

## Links
- Live app: https://alkawari.vercel.app
- Repository: https://github.com/DrApkFile/Alkawari
- Demo video (under 3 minutes): <video link>
- Proof page (every transaction, read from the chain): https://alkawari.vercel.app/proof
- Live status: https://alkawari.vercel.app/status
- Try to break it: https://alkawari.vercel.app/break

## Short description (for the card)
Type a money rule in your own words. Alkawari turns it into a capped on-chain rule,
shows you a summary written by code (not by the AI), and Reactive Network runs it on
Base and Unichain with nobody online. Refusals are named on chain, and alerts reach
Telegram.

---

## Description

### The problem
Recurring money chores are easy to forget and easy to get wrong: send part of every
payment to savings, pay family when income lands, notice when something moves in
your wallet. Almost every on-chain automation we found at this buildathon is one
fixed automation in Solidity. A non-developer can change its numbers, never the
automation.

### What Alkawari does
1. You type a rule: *"When I get USDC on Base, send 10% to my savings."*
2. A model fills in a structured plan. A deterministic verifier accepts it or refuses
   it with a named reason. The summary you read and sign is rendered by code from the
   verified plan, including the most the rule could ever spend. Addresses not in your
   contacts get a NEW ADDRESS warning.
3. You sign the approval and the rule. After that, Reactive Network carries every
   trigger to the right chain. Our server is not on the execution path: turn it off
   and existing rules keep running.
4. On every run the executor re-checks the caps and either pays or records a refusal
   by name (for example `DAILY_CAP`). Alerts go to Telegram through a hosted bot you
   link with one signature.

Rule blocks today: **triggers** are a token received (optionally above a minimum), a
schedule, an NFT leaving your wallet, or an approval of your tokens above a
threshold; **actions** are send a fixed amount, send a percent, or alert only. Watch
triggers are alert-only by contract.

### How it uses Reactive
- **One shared engine** on Lasna. It subscribes **inside `react()`** when a rule is
  created and unsubscribes when the last rule using a subscription is dropped
  (reference-counted; shared and closed live, C13).
- **One trigger, many chains.** A single Base payment fans out to executors on Base
  and Unichain, each enforcing its own caps (C12).
- **Log-shape routing.** ERC-20 and ERC-721 `Transfer` share a topic; the engine tells
  them apart by shape and routes watch events to a separate callback, leaving the
  money-path functions byte-identical in source (D48).
- A real out-of-gas failure on Circle USDC led us to measure that the callback proxy
  keeps a fixed gas reserve from the requested limit, and to raise the limit (D13).

### Proof (deployment 3, live testnet)
Full table with Lasna reactions: README "For judges" and `/proof`.

| What | Transaction | Claim |
|---|---|---|
| Payment on Base (trigger) | [0xe2ae97e8…](https://sepolia.basescan.org/tx/0xe2ae97e899d23977490ce1a7daef4480938db883616eca4c925b321755d0ce1e) | C12 |
| Base rule paid 1 USDC | [0xf21145e9…](https://sepolia.basescan.org/tx/0xf21145e94bf5be0662b4258f6abcd91ec6f9318338f984b6bf0f8e6215968a8f) | C12 |
| Unichain rule paid 1 USDC, same payment | [0xa6015e89…](https://sepolia.uniscan.xyz/tx/0xa6015e89a3756b4cafe401e55dbcbbb59063559319c0b1c09f099c128e10db4a) | C12 |
| Third payment of the day (trigger) | [0xf9844ad7…](https://sepolia.basescan.org/tx/0xf9844ad77153936935dfd5712bb476778aa4d54ba16465d739113e1033bd3426) | C9 |
| Base refused: `DAILY_CAP`, nothing moved | [0x37ed7076…](https://sepolia.basescan.org/tx/0x37ed707622ba4319d779152493c6c2c353ee32df750007d040811708f5c9fc11) | C9, C10 |
| Unichain refused: `DAILY_CAP`, same trigger key | [0x69dd64ed…](https://sepolia.uniscan.xyz/tx/0x69dd64edfae69fba677f78644ab029784118c7bf1491009b0a1bc98a869af7f7) | C9, C10 |
| NFT left the wallet → alert | [0xcf870830…](https://sepolia.basescan.org/tx/0xcf870830f3f4dead180473d403fe0cbcaef586d565bc6e8f3c4a8ba885389622) → [0x2cf62c88…](https://sepolia.basescan.org/tx/0x2cf62c880b0ad7727c9f41c1c1e7480248258c448facdf3587c7a270f20f48ac) | C23 |
| 3 USDC approval, threshold 2 USDC → alert | [0xe93b198a…](https://sepolia.basescan.org/tx/0xe93b198a0a0dd0697d8f38ee3901b922af6703cee356c3b0cf85395f2a85d86b) → [0x63c1cc49…](https://sepolia.basescan.org/tx/0x63c1cc4928764fbf1671a523f8c04d53bebf2fef00af0f672545d575bd26c9b8) | C24 |
| 1 USDC approval, below the threshold → no alert | [0x7c287f22…](https://sepolia.basescan.org/tx/0x7c287f221a60a366c14bc5f3cda4ef4fb90960fd8d054c5ccfb1d0ef480f88f9) | C24 |

Contracts (deployment 3):
- Engine, Lasna: [0x1222F30d72E3f02393De018B0F918891a7e725CE](https://lasna.reactscan.net/address/0x1222F30d72E3f02393De018B0F918891a7e725CE)
- Executor, Base Sepolia: [0x9cA7A8D95ccd2673e080Ba1b68D90C153b34b487](https://sepolia.basescan.org/address/0x9cA7A8D95ccd2673e080Ba1b68D90C153b34b487)
- Executor, Unichain Sepolia: [0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372](https://sepolia.uniscan.xyz/address/0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372)
- DEMO NFT (demo only), Base Sepolia: [0x2CB6B1687C2520B0b7F94604B9BC76D4c1Dacc68](https://sepolia.basescan.org/address/0x2CB6B1687C2520B0b7F94604B9BC76D4c1Dacc68)

All four are verified on Sourcify as exact matches (C29); links in the README's
"Addresses" section.

Measured from chain timestamps (C11): median **1.5 s** from payment to result on Base
(n=10) and **2.5 s** from a Base payment to a result on Unichain (n=4).

### Safety evidence
- **Benchmark (C22):** across runs 001–007, 135 distinct sentences tested 180 times,
  the verifier accepted **0 unsafe plans**. With the verifier switched off, 12 runs
  would have been unsafe; it refused all 12.
- **Usefulness (C2, C3):** on 30 requests written by a challenger model, 5/5 in-scope
  rules were correct and working; 25/25 others were refused with a named reason.
- **Contract rigour:** the tests kill 55 of 57 hand-written mutants of the executor,
  and the 2 survivors are equivalent (C15); they kill 37 of 37 mutants of the watch
  code on the source deployment 3 runs (C27). 12 invariants held over 512 fuzzing
  runs of depth 200 per suite (C28).
- **Read-back receipts:** after you sign, the app reads the rule back from the chain
  and checks it renders to the exact summary you signed.
- **Change by sentence:** "make it 3 a day" shows a field-by-field diff and warns that
  a new rule's daily count starts at zero (a cap-bypass we found and handle).
- **`/break`:** judges can type any attack and see the model output, the verifier's
  verdict, and what would have happened without the verifier.

### Honest limits
Testnet only. Rules are one trigger plus one action. Testnet schedules expire within
7 days (C18). The benchmark is small (5 in-scope items, C2), and our fork checks simulate the
Reactive leg; the live runs above do not. Typed addresses are the user's
responsibility, made visible by the NEW ADDRESS warning. Not audited. Full list:
`LIMITS.md`.

### Built with
Reactive Network (reactive-lib-omni), Solidity and Foundry, Next.js, viem, Groq
(gpt-oss-120b), Cloudflare Workers and D1 (hosted Telegram bot). Everything was built
during the buildathon; dependencies are listed in the README.

### Team
Shaida (<handle>)
