import { UINT256_MAX } from "../solidity.ts";

const DECIMAL_PATTERN = /^(0|[1-9]\d*)(?:\.(\d+))?$/;

export function parseBaseUnits(text: string, decimals: number): bigint | null {
  const match = DECIMAL_PATTERN.exec(text);
  if (match === null) return null;
  const whole = match[1] ?? "";
  const fraction = match[2] ?? "";
  if (fraction.length > decimals) return null;
  const scaledFraction = fraction.length === 0 ? 0n : BigInt(fraction.padEnd(decimals, "0"));
  const value = BigInt(whole) * 10n ** BigInt(decimals) + scaledFraction;
  return value > UINT256_MAX ? null : value;
}

export function wholeTokens(count: bigint, decimals: number): bigint {
  return count * 10n ** BigInt(decimals);
}
