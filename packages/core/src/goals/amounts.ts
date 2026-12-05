import { maxUint256, parseUnits } from "viem";
import { GOAL_LIMITS } from "./limits.ts";

export function goalAmount(text: string): bigint | null {
  if (!/^(0|[1-9]\d*)(\.\d+)?$/.test(text)) return null;
  const fraction = text.split(".")[1];
  if (fraction !== undefined && fraction.length > GOAL_LIMITS.USDC_DECIMALS) return null;
  try {
    const amount = parseUnits(text, GOAL_LIMITS.USDC_DECIMALS);
    return amount <= maxUint256 ? amount : null;
  } catch {
    return null;
  }
}
