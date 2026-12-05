# Framework versions: differences from training data

Recorded the first time each was hit. Installed versions are the source of truth.

## Foundry 1.10.0 (forge-std v1.17.0, solc 0.8.30)
- Checked: 2026-11-27, `forge --version` → 1.10.0 (083e229).
- `forge build` runs `forge lint` automatically and prints warnings (block-timestamp,
  unsafe-typecast, reentrancy-events, calls-loop, ...). Warnings do not fail the build.
  Inline `// forge-lint: disable-next-line` is a comment and our ESLint-style rule bans
  comments, so suppress a lint only via `[lint]` in `foundry.toml`, if at all.
  `block-timestamp` is expected: A06 requires `block.timestamp` for every window.
- solc 0.8.30: `uint256(IFoo.SomeEvent.selector)` is **not** a compile-time constant
  (error 8349) when used to initialise a `constant`. Use
  `uint256(keccak256("SomeEvent(type,...)"))` and pin it with a test against
  `IFoo.SomeEvent.selector` (done in `EngineReactTest.test_subscribesToExecutorLifecycleEventsWhenAnExecutorIsAdded`).
- `vm.cool(address)` exists: marks an account's storage cold so gas measurements inside
  one test transaction aren't flattered by warm slots.
- `vm.readFile` needs `fs_permissions` in `foundry.toml` (we grant read on `./src` only).
- `[lint] exclude_lints = ["block-timestamp"]` in `foundry.toml` works in 1.10.0. Once it's
  excluded, a separate `environment-read-across-mutation` lint still flags tests that read
  `block.timestamp` after `vm.warp` (intended in tests).
- The `reentrancy-events` lint is interprocedural and loop-aware: an emit inside a loop
  is flagged when an earlier iteration made an external call, even if each iteration
  emits before its own call.

## TypeScript 6.0.3 (not 7), typescript-eslint 8.74.0, ESLint 10.16.0
- Checked: 2026-11-27. `npm view typescript` → latest 7.0.2, but typescript-eslint 8.74.0 has the peer
  `typescript >=4.8.4 <6.1.0`, so we pin 6.0.3.
- TS 6 with `moduleResolution: Bundler`: `.ts` import paths need `allowImportingTsExtensions` (only allowed with `noEmit`).
- TS 6 rejects explicit command-line files beside a `tsconfig.json` with TS5112. Use `--ignoreConfig` and explicit project-equivalent strict options for a focused file check, or use `-p` for the project. Confirmed with installed `tsc --help --all` and the [release notes](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html).
- ESLint 10 loads `eslint.config.ts` only if `jiti` is installed.
- `tseslint.config(...)` is deprecated (flagged by `no-deprecated` in strictTypeChecked); use `defineConfig` from `eslint/config`.
- `restrict-template-expressions` no longer accepts `allowBigInt`; bigint in templates passes with `allowNumber: true`.

## Zod 4.6.7, Vitest 5.1.2, fast-check 4.11.0
- Zod 4: `z.strictObject({...})` refuses unknown keys; an unknown top-level key gives an issue with an empty `path`.
  `z.number().int()` refuses values outside the safe-integer range (2^60 fails).
- Vitest 5 runs `.ts` with `with { type: "json" }` imports, and `toMatchSnapshot` writes `__snapshots__/` on first run.
- fast-check 4: `fc.sample(arb, { seed, numRuns })` is deterministic for a fixed seed; `fc.option(arb, { nil: null, freq })`.

## Foundry JSON fixtures (forge 1.10.0)
- Checked 2026-12-05 with solc 0.8.30: a fixed array in a struct cannot use a library-member constant expression as its length. A file-level literal constant supplies the shared capacity for the array and its limits library.
- `vm.parseJson*` re-parses the whole string on every call. Parsing one entry at a time from a 270 KB fixture
  ran out of the 1.07B test gas. Decode the array once: `abi.decode(vm.parseJson(json, ".accepted"), (Entry[]))`,
  with the struct fields in **alphabetical order of the JSON keys** (a JSON key named `calldata` can map to a
  field named `data`).
- `vm.snapshotState()` / `vm.revertToState(id)` are the current names (not `snapshot`/`revertTo`).

## Zod 4.6.7 JSON Schema export, Node 24
- `z.toJSONSchema(schema)` exists. It emits `oneOf` for `z.discriminatedUnion` and
  `anyOf` with `{type:"null"}` for `.nullable()`. Groq strict mode needs `anyOf` and
  an object at the top level, so the planner's response schema is hand-written,
  with a drift test against `z.toJSONSchema(plannerOutputSchema)`.
- Node 24 has `process.loadEnvFile(path)` (we use it in the eval scripts) and
  `AbortSignal.timeout(ms)`, which rejects `fetch` with a `TimeoutError`.

## Next.js 16.4.6 (Turbopack), React 19.3.1, viem 2.58.8, Playwright 1.65.1
- Checked: 2026-11-28. `next build` uses Turbopack by default. It found the workspace root from the root lockfile, so `@alkawari/core` (which imports `../../../contracts/addresses.json` with `with { type: "json" }`) built with only `transpilePackages`; no `turbopack.root` was needed.
- `node_modules/next/AGENTS.md` says to read `node_modules/next/dist/docs/` first. Page `params` and `searchParams` are Promises (`await params`); bigint props pass from a server component to a client component.
- `next build` rewrites `app/tsconfig.json` formatting (arrays one item per line) but kept our options.
- viem `isAddress(x, { strict: true })` accepts an all-lowercase address; only mixed case is checksum-checked. `decodeErrorResult`'s return type names only the errors in the ABI you pass, so the app ABI lists `Error(string)` and `Panic(uint256)` explicitly.
- TS 6 infers a type predicate from `array.find((e) => e.name === "X")`, so a later `e.name === "X"` check is flagged by `no-unnecessary-condition`.
- Playwright 1.65.1 uses chromium build 1255; its TS loader imported `@alkawari/core` (JSON import attributes and `.ts` paths) in a spec without config.
- Checked 2026-12-05: viem 2.58.8 marks `getFunctionSelector` deprecated; use `toFunctionSelector`. Strict ESLint treats the old alias as an error.

## viem 2.58.8 `simulateCalls`, Zod 4.6.7 unions (checked 2026-12-01)
- `simulateCalls(client, { account, blockNumber, calls })` sends `eth_simulateV1` with one block whose calls are `[...calls, { to: zeroAddress }]`, and drops the last result. A mock RPC must answer one result per call it is sent, or viem returns fewer results than calls. Both public testnet RPCs (sepolia.base.org, sepolia.unichain.org) answered `eth_simulateV1` on 2026-12-01, and state carries from call to call (a second `cancelRule` of the same rule reverted `RuleIsCancelled`).
- A failed call's `result.data` is the raw revert data; `decodeErrorResult` decodes it with the executor's error ABI.
- `z.discriminatedUnion` throws `Duplicate discriminator value` at first parse when two branches share a literal; use `z.union` for that case.

## next/font/google in Next 16.4.6 (found 2026-12-04)
- The docs describe `weight: "100 900"` ranges for variable fonts, but the generated
  types for `Fraunces` and `Instrument_Sans` only accept a single weight, an array, or
  `"variable"`. A range string is a type error. Use `weight: "variable"` (the whole
  `wght` axis ships) and keep the weights actually used in CSS.
- `axes` (e.g. `["SOFT", "WONK", "opsz"]` for Fraunces) needs the variable weight.
- Fonts are downloaded at build time and served from `/_next/static/media/`; the build
  needs network access to Google Fonts.
