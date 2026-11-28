import { formatUnits } from "viem";

export function tokenAmount(baseUnits: string, decimals: number, symbol: string): string {
  return `${formatUnits(BigInt(baseUnits), decimals)} ${symbol}`;
}
