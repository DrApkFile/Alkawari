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
