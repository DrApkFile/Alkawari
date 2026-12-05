# Hosting the app on Vercel's free tier

The existing production app is [alkawari.vercel.app](https://alkawari.vercel.app).
Its GitHub integration deploys pushes to `master`; a local Vercel CLI login is
not required for that path. Validate changes before pushing, then verify the
deployed routes. The settings below describe the monorepo setup; check setting
names in the dashboard when changing hosting configuration.

## What gets deployed
Only the Next.js app in `app/`. It imports `@alkawari/core` and `@alkawari/planner`
from `packages/` (npm workspaces) and reads committed files outside `app/`:
`contracts/addresses.json`, `contracts/goals-addresses.json`, `evidence/proof.json`
and `evidence/break-recorded.json`.
The contracts are already deployed on testnets and are not part of this.

Our server is never on a rule's execution path (invariant 6). The deployed app plans
and checks; the wallet signs; the chain runs the rule. Turning the app off stops no rule.

## Steps
1. Push the repository to GitHub (or GitLab or Bitbucket). Vercel deploys from a Git
   repository.
2. In Vercel, **Add New → Project**, import the repository.
3. **Root Directory**: `app`. Leave **Include files outside the root directory in the
   Build Step** switched on: the app needs `packages/`, `contracts/addresses.json` and
   `evidence/`.
4. **Framework preset**: Next.js. **Build command**: `next build` (the default).
   **Install command**: `npm ci --prefix ..`, so the root lockfile and the workspaces
   are installed (exact pins, committed lockfile).
5. **Node.js version**: 24.x (`package.json` has `"engines": { "node": ">=24" }`). If
   24.x is not offered, do not deploy on an older Node: the planner uses Node 24 APIs.
6. **Environment variables**: add `GROQ_API_KEY` with your Groq key, for Production
   (and Preview only if you want previews to spend the same quota). It is a server
   variable: never give it a `NEXT_PUBLIC_` prefix, which would put it in the browser
   bundle. The gate's bundle test (D38) checks a local build for `GROQ_API_KEY`,
   `gsk_` and `api.groq.com`; it does not check Vercel's build.
   Also add `ALKAWARI_PLANNER_RECORDS` = `off` (D42). Vercel's function filesystem is
   read-only, so planner-call records can't be written there. With `off`, `/api/plan`
   writes nothing and every reply says "Not recorded". Any value other than `on`,
   `off` or empty makes `/api/plan` refuse with `RECORDING_MISCONFIGURED`.
7. Deploy. Open `/proof` first: it needs no key and no wallet, so it shows whether the
   build itself is sound. Then open `/status`: every check must be green or amber with
   a reason. Red means a judge will see something broken.
8. **Last step: run the judge-eye audit against the deployed URL** from a clean clone:
   `npm ci && npx playwright install chromium && npm run judge:audit -- https://<your-app>.vercel.app`.
   It opens the landing page `/` (the heading is shown at full opacity, "Make a
   promise" links to `/app`, the latency card shows a measured value, no sideways
   scroll), then the rule writer at `/app` (demo contacts, no wallet, the sentence
   "When I get USDC on Base, send 10% to my savings"), calls `/api/plan` with the demo
   contacts, and opens `/proof`,
   `/break`, `/status`, `/api/status` and the receipt of Unichain rule 2, at 390 px. It
   fails on anything empty, zero-sample, ✗, an error, an amount in base units or a
   placeholder, and writes `evidence/judge-audit-<UTC time>.json` either way. Commit
   that file, failed runs included. Do not announce the URL until it passes.

## Pages and what they need

| Page | Wallet | `GROQ_API_KEY` | Works read-only? |
|---|---|---|---|
| `/proof` | no | no | Yes. Renders `evidence/proof.json`; transaction links go to public explorers. |
| `/break` | no | yes | Yes. Uses the DEMO wallet and address book; signs nothing. Without the key every attempt returns `PLANNER_NOT_CONFIGURED`. |
| `/rule/<chainId>/<ruleId>` | no | no | Yes for status: it reads executor, proxy and engine events over public RPC. Cancel and "Change this rule" need the owner's wallet. |
| `/rule/<chainId>/<ruleId>/receipt` | no | no | Partly. The rule as the chain holds it and its runs show in any browser; the signed summary and the ✓/✗ comparison exist only in the browser that signed. A rule the RPC doesn't show yet is retried 3 × 5 s, then "Not readable yet — read again". |
| `/` (landing) | no | no | Yes. Static page: the background video comes from a CloudFront URL and the font from db.onlinewebfonts.com, both third-party hosts; if either fails, a poster frame (`app/public/hero-poster.jpg`) over a blue-grey gradient and the Helvetica/Arial fallback stack show instead. The latency figure is read from `evidence/latency.json` at build time. Old links to a rule-writer section (`/#rules-title` and the like) are sent to the same section on `/app`. |
| `/app` (write a rule) | to sign only | yes | Yes up to signing. Without a wallet the plan is checked for the DEMO preview wallet `0x3b65c4f93447dFeE916DdAA5273C3757df7B5084` and pre-flight runs as `eth_call` from it; "Use demo contacts" (on when the browser has no saved book) loads the /break address book. Signing says "Connect a wallet to sign". "My rules" lists only rules created in this browser. |
| `/status`, `/api/status` | no | for the Groq checks | Yes. Live, read-only: Groq, each RPC's latest block, engine lREACT and debt, each executor's ETH and callbacks left at the measured cost (`evidence/callback-cost.json`), time since the last executed run. Cached 30 s per instance. |

## Known problems on Vercel (not fixed)
- **Planner-call records** (D42, fixed). `/api/plan` writes a record to
  `app/.planner-calls/` only when `ALKAWARI_PLANNER_RECORDS` is unset, empty or `on`.
  Set it to `off` on Vercel. If it is left on and the write fails (for example
  `EROFS`), the request still returns the checked plan and the reply says the record
  failed, with the error code. With `off` there is no record of hosted calls at all:
  a judge's planner calls on the hosted app leave no evidence on our side. `/api/break`
  writes nothing either way (D41).
- **The `/break` rate limit and daily cap live in the function's memory** (D41). Each
  warm instance keeps its own counters and a cold start resets them, so on Vercel they
  are per instance, best effort, not a global guarantee. The hard limit is Groq's own
  free-tier quota: when Groq answers 429 the page shows `PLANNER_BUSY` and the recorded
  attempts, never a made-up answer. A shared counter (Vercel KV, Upstash) would make
  the cap global; not built.
- **Function duration.** A planner call may take up to 30 s per attempt and retries
  a 429 up to twice (D23). If the plan's default function timeout is shorter, set a
  longer one in the project settings or with `export const maxDuration` in the two
  route files; neither is done here.
- **Public RPC limits.** Chain time and the rule pages use public RPC endpoints
  (Base Sepolia, Unichain Sepolia, Lasna). Under load they rate-limit; the app then
  shows `CHAIN_TIME_UNAVAILABLE` or "not checked", never a guessed value.
