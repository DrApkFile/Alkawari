import { encodeAbiParameters, erc20Abi, keccak256, pad, toHex, type Address } from "viem";
import type { ForkClients } from "./forkClients.ts";

const FIAT_TOKEN_BALANCES_SLOT = 9n;

export async function usdcBalance(clients: ForkClients, token: Address, holder: Address): Promise<bigint> {
  return clients.pub.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [holder] });
}

export async function setUsdcBalance(clients: ForkClients, token: Address, holder: Address, amount: bigint): Promise<void> {
  const slot = keccak256(encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [holder, FIAT_TOKEN_BALANCES_SLOT]));
  await clients.test.setStorageAt({ address: token, index: slot, value: pad(toHex(amount), { size: 32 }) });
  const actual = await usdcBalance(clients, token, holder);
  if (actual !== amount) throw new Error(`could not set USDC balance of ${holder}: read ${actual}, wanted ${amount}`);
}
