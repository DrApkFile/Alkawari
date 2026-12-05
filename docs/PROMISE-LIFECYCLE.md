# Managing a promise

These controls are implemented in the repository. Updating the hosted app is a separate release; a passing local test does not establish that a hosted deployment is serving this version. All supported networks are public testnets.

## Find a promise from another browser

Open `/app` and connect the wallet that owns the promise. **My promises** reads the known executors and filters their stored rules by owner. It does not depend on this browser having created them. Use **Read older promises** until the search finishes; an interrupted read can be retried without skipping the unread rules. Previous deployments are an explicit opt-in.

Open a rule to inspect its executor and engine events. The event panel reports which blocks were read; an incomplete scan is not proof that nothing happened. The current executor stores the trigger fields needed for a read-only receipt. Older executors can still need their creation event.

## Pause, resume or cancel

**Manage this promise** reads the latest rule, checks the connected owner, simulates the selected action and then opens the wallet. Pause stops execution on the executor; resume permits future eligible triggers. Cancellation is permanent. Neither resuming nor funding replays a trigger that was already refused.

A submitted transaction is recorded locally before its receipt is checked. **UNKNOWN** means its result has not been established. Keep its transaction link and use **Read this transaction again**. Reloading restores the known pending action and blocks another submission. Unavailable or corrupt browser storage disables new actions instead of pretending no transaction exists. Clearing storage removes that recovery information.

Pausing leaves the engine subscription open. Reactions and refused callbacks can still cost fees. Cancellation must reach the engine before its subscription can close.

## Understand funding

**Rule health and funding** shows the owner's action-token balance, allowance to the executor, and this rule's remaining daily budget. Daily caps belong to each rule. Allowance is shared across the owner's rules on the same executor; it is not an extra independent budget for each promise.

The allowance form sets a reviewed total allowance. Its maximum derives from this rule's daily cap, remaining term and bounded approval horizon. Reducing allowance can affect other promises; setting it to zero revokes that executor's token permission while leaving the rules stored.

Service funding is separate. The executor needs native tokens on its own network, and the engine needs Reactive fee credit. Contract balance, prepaid credit and outstanding debt are displayed separately. Any outstanding service debt blocks service even when a contract balance is positive. A failed read stays unknown.

**Add fee credit** prepares a deposit through the service provider pinned to the deployment. It pays debt before adding prepaid credit. The wallet reviews the chosen native-token amount and network. These contracts are shared testnet services: a deposit is not credit reserved for your wallet and has no automatic refund. A confirmed funding transaction is checked against its mined sender, destination, calldata and native value; a successful receipt alone is insufficient.

## Keep a receipt

On a receipt page, **Download receipt** exports the original browser's summary and creation details when available. Another browser can use **Check a receipt file** on the same rule's receipt page without connecting or signing.

An imported file is an untrusted copy. Its fingerprint detects inconsistent file contents; it does not establish who wrote or approved them. The app checks the claimed creation event and compares rule parameters with public chain data. Contact labels and default-limit wording can differ between browsers even when parameters match. Imported files never become trusted local signing history.

## What remains outside this release

Mainnet operation, atomic rule replacement with spending carry-over, per-user reserved fee budgets and automatic retry queues are not implemented here. Changing a rule still uses the existing cancel-and-create flow and its warnings. See [ROADMAP](../ROADMAP.md), [honest limits](../LIMITS.md) and the [threat model](../THREAT_MODEL.md).
