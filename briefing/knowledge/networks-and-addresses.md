# Networks and addresses

Researched: 2026-11-26
Primary sources (fetched):
- https://dev.reactive.network/reactive-mainnet
- https://dev.reactive.network/origins-and-destinations

Re-read these pages before any deploy. Pin what was verified in
`contracts/addresses.json` and have the deploy script refuse anything else.
**Never mix mainnet and testnet chains in one rule** (docs say so explicitly).

## Reactive networks
| Network | Chain ID | RPC | Explorer | Currency |
|---|---|---|---|---|
| Reactive Mainnet | 1597 | https://mainnet-rpc.rnk.dev/ | https://reactscan.net/ | REACT |
| Reactive Lasna (testnet) | 5318007 | https://lasna-rpc.rnk.dev/ | https://lasna.reactscan.net/ | lREACT |

System contract on both: `0x8888888888888888888888888888888888888888`.
CRON emitter on both: `0x0000000000000000000000000000000000fffFfF`.

## Testnet lREACT faucet
Send Sepolia ETH to a faucet contract (rate 1 ETH → 100 lREACT, max 5 ETH per tx;
anything above is lost):
- Ethereum Sepolia: `0x9b9BB25f1A81078C544C829c5EB7822d747Cf434`
- Base Sepolia: `0x2afaFD298b23b62760711756088F75B7409f5967`
- CLI: `cast send <faucet> "request(address)" <you> --value 0.1ether`
- Used and confirmed on 2026-11-27: the Ethereum Sepolia route. Tx `0x3a174253672e5508a5d397588eb439029447e88882f037454558c82e6a16a5ac` sent 0.01 ETH to `0x9b9B…f434` and returned 1 lREACT on Lasna, matching the 1 → 100 rate. This funded the second deployment (REALITY_SPIKES, Deployments).

## Testnet ETH and USDC faucets (checked 2026-11-26; limits change)
- Base Sepolia: Coinbase CDP faucet (up to 0.1 ETH / 24 h, also test USDC);
  Alchemy (0.1 ETH / 24 h, wallet must have a low testnet balance).
- Unichain Sepolia: Alchemy (0.1 ETH / 24 h), QuickNode (every 12 h), Superchain
  (0.05 ETH / 24 h); **Circle faucet gives test USDC on Unichain Sepolia (hourly)**.
- Prefer Circle's test USDC over our own mock token where available; it's the
  token people recognise. Pin its address per chain after reading `symbol()`/`decimals()`.

## Testnet origins/destinations (all ✅ origin and destination)
| Chain | ID | Callback proxy |
|---|---|---|
| Ethereum Sepolia | 11155111 | 0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4 |
| Base Sepolia | 84532 | 0x476F44b11F5C942c58f4c8E3d0300E5710743585 |
| Unichain Sepolia | 1301 | 0x775c9B990ADe401060B78D0e98684eEf8d2466C1 |
| Reactive Lasna | 5318007 | 0x8888888888888888888888888888888888888888 |

## Mainnet origins/destinations (all ✅)
| Chain | ID | Callback proxy |
|---|---|---|
| Ethereum | 1 | 0xFCE1F192F489c988392aBC16E91e359d540d94Fe |
| Base | 8453 | 0xCc780DdE33f56f55dE778D42c930959374a4a068 |
| Unichain | 130 | 0x754120EC7a6eF81E4c5c835AA603C63Da64693E6 |
| Arbitrum | 42161 | 0xaee8d2deBaB5bE353bfec167C58a549923892e11 |
| Avalanche | 43114 | 0x8bdfC7e564B90b31c49Cf1079d4c44400F4e14B4 |
| BSC | 56 | 0xfc41eE9d3A836b41399BEcce83b06B3e5650f3BB |
| HyperEVM | 999 | 0x754120EC7a6eF81E4c5c835AA603C63Da64693E6 |
| Robinhood | 4663 | 0x476F44b11F5C942c58f4c8E3d0300E5710743585 |
| Reactive | 1597 | 0x8888888888888888888888888888888888888888 |

## Docs drift already seen
- An older entrant's README (Proven, Mar 2026) and FlowPilot list Unichain Sepolia's
  proxy as `0x9299472A6399Fd1027ebF067571Eb3e3D7837FC4`. The docs list
  `0x775c9B990ADe401060B78D0e98684eEf8d2466C1`. **Resolved 2026-11-27 (REALITY_SPIKES S2,
  read-only evidence):** `0x775c…66C1` is a 218-byte proxy whose implementation
  `0xd00a7f9034337d900e68b20c0da45c3a4f1bf784` has code keccak
  `0x58346a43df5dfbbb297192e5cebf1617cdef9eade8463ae8896d481819649858`, the same code as
  Base Sepolia's proxy implementation `0x49e4ac6954e39c006b0a31955a26a9655c7ce059`, which
  delivered our live callbacks. `0x9299…7FC4` is a 6,312-byte standalone contract, the
  pre-Omni proxy. **Never use it**; the deploy script refuses it. A live callback on
  Unichain Sepolia is still to come (second executor).
- Several proxies share addresses across chains (Base Sepolia = Robinhood mainnet;
  Unichain mainnet = HyperEVM). Not an error by itself; confirm bytecode exists on
  the chain you deploy to.

## Base Sepolia timing rule (event rule)
Base Sepolia produces 200 ms blocks since its Denim upgrade. Use timestamps, never
block counts, for any timer, cooldown, daily cap window or deadline.

## Token addresses
| Chain | Token | Address | Decimals | Checked on chain |
|---|---|---|---|---|
| Base Sepolia 84532 | Circle USDC | `0x036CbD53842c5426634e7929541eC2318f3dCF7e` | 6 | yes: read by `deployExecutor` before the second deployment, and live transfers in leash run 1 |
| Unichain Sepolia 1301 | Circle USDC | `0x31d0220469e10c4E71834a79b1f276d740d3768F` | 6 (given, not read yet) | **no**: read `decimals()` on Unichain Sepolia before marking it checked |

Do not let the model supply any address. Pin a per-chain token list
(`app/src/tokens/<chainId>.ts`) with symbol, address, decimals, each verified by
reading `symbol()`/`decimals()` on-chain in a spike. For testnets we deploy our own
mock USDC (labelled `mUSDC (test)` everywhere).
