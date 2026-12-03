export type Level = "green" | "amber" | "red";

export interface Check {
  readonly id: string;
  readonly title: string;
  readonly level: Level;
  readonly value: string;
  readonly reason: string;
  readonly raw: string | null;
}

export interface StatusReport {
  readonly kind: "status";
  readonly checkedAt: string;
  readonly overall: Level;
  readonly checks: readonly Check[];
}

export function overallOf(checks: readonly Check[]): Level {
  if (checks.some((check) => check.level === "red")) return "red";
  return checks.some((check) => check.level === "amber") ? "amber" : "green";
}
