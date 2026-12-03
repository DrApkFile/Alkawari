import type { Address } from "viem";
import { TESTNET_REGISTRY } from "@alkawari/core";
import type { AmountToken } from "./format.ts";

export const PREVIEW_OWNER: Address = "0x3b65c4f93447dFeE916DdAA5273C3757df7B5084";

export const PREVIEW_NOTE =
  "DEMO preview wallet. With no wallet connected, Alkawari plans for this fixed testnet address and runs the pre-flight as eth_call from it. Nothing is signed or sent; the result is the real simulation against the latest block.";

export interface PreviewFunds {
  readonly token: AmountToken;
  readonly balance: bigint;
  readonly allowance: bigint;
}

export interface Erc20Reader {
  readonly balanceOf: (token: Address, owner: Address) => Promise<bigint>;
  readonly allowance: (token: Address, owner: Address, spender: Address) => Promise<bigint>;
}

export async function readPreviewFunds(reader: Erc20Reader, chainId: number, owner: Address): Promise<PreviewFunds | null> {
  const chain = TESTNET_REGISTRY.chains.find((entry) => entry.chainId === chainId);
  const token = chain?.tokens[0];
  if (chain === undefined || token === undefined) return null;
  const [balance, allowance] = await Promise.all([reader.balanceOf(token.address, owner), reader.allowance(token.address, owner, chain.executor)]);
  return { token: { symbol: token.symbol, decimals: token.decimals }, balance, allowance };
}
