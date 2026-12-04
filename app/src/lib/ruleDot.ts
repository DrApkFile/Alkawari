import type { ChainRule } from "@alkawari/core";

export type Dot = "active" | "paused" | "cancelled" | "expired" | "unknown";

export const DOT_TEXT: Readonly<Record<Dot, string>> = {
  active: "Active",
  paused: "Paused",
  cancelled: "Cancelled",
  expired: "Expired",
  unknown: "Status not read: open its page",
};

export function ruleDot(rule: Pick<ChainRule, "cancelled" | "paused" | "expiresAt" | "owner">, chainNow: bigint): Dot {
  if (rule.cancelled) return "cancelled";
  if (rule.expiresAt !== 0n && rule.expiresAt <= chainNow) return "expired";
  if (rule.paused) return "paused";
  return "active";
}
