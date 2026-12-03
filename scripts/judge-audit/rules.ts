export interface Forbidden {
  readonly pattern: RegExp;
  readonly why: string;
}

export const FORBIDDEN: readonly Forbidden[] = [
  { pattern: /✗/, why: "shows ✗" },
  { pattern: /could not compare/i, why: "could not compare" },
  { pattern: /Not readable yet/, why: "read-back not readable" },
  { pattern: /\bbase units\b/, why: "amount in base units outside the raw detail" },
  { pattern: /\bundefined\b/, why: "placeholder 'undefined'" },
  { pattern: /\bNaN\b/, why: "placeholder 'NaN'" },
  { pattern: /\[object Object\]/, why: "placeholder '[object Object]'" },
  { pattern: /\bTODO\b|lorem ipsum|\bplaceholder\b/i, why: "placeholder text" },
  { pattern: /\bn\s*=\s*0\b|sample size of 0|\b0 samples\b/i, why: "zero-sample figure" },
  { pattern: /Could not (read|reach)|Stale: the last refresh failed/, why: "a read failed" },
  { pattern: /PLANNER_NOT_CONFIGURED|PLANNER_BUSY|CHAIN_TIME_UNAVAILABLE/, why: "error code shown" },
];

export function textFindings(text: string): string[] {
  return FORBIDDEN.flatMap((rule) => {
    const match = rule.pattern.exec(text);
    if (match === null) return [];
    const start = Math.max(0, match.index - 60);
    return [`${rule.why}: "…${text.slice(start, match.index + match[0].length + 60).replace(/\s+/g, " ").trim()}…"`];
  });
}

export function evidenceName(at: Date): string {
  return `judge-audit-${at.toISOString().replace(/:/g, "-").replace(/\.\d{3}Z$/, "Z")}.json`;
}
