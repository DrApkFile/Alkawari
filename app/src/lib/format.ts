import { formatUnits } from "@alkawari/core";

export interface AmountToken {
  readonly symbol: string;
  readonly decimals: number;
}

export interface ShownAmount {
  readonly text: string;
  readonly raw: string;
}

export function tokenAmount(baseUnits: string, decimals: number, symbol: string): string {
  return `${formatUnits(BigInt(baseUnits), decimals)} ${symbol}`;
}

export function shownAmount(baseUnits: bigint, token: AmountToken | null): ShownAmount {
  const raw = `${baseUnits.toString()} base units`;
  return token === null ? { text: "an amount in a token Alkawari does not list", raw } : { text: `${formatUnits(baseUnits, token.decimals)} ${token.symbol}`, raw };
}

export const ETH: AmountToken = { symbol: "ETH", decimals: 18 };
export const LREACT: AmountToken = { symbol: "lREACT", decimals: 18 };
