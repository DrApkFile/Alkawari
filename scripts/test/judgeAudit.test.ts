import { describe, expect, it } from "vitest";
import { evidenceName, textFindings } from "../judge-audit/rules.ts";

describe("judge audit text rules", () => {
  it("passes a page that shows real values in token units", () => {
    expect(textFindings("Rule 2 on Unichain Sepolia: 1 executed, 0 refused. sent 1 USDC ✓ matches the chain")).toEqual([]);
  });

  it.each([
    ["✗ could not compare: no rule with this number", "shows ✗"],
    ["Not readable yet — read again", "read-back not readable"],
    ["sent 1000000 base units", "amount in base units outside the raw detail"],
    ["balance undefined", "placeholder 'undefined'"],
    ["median latency n=0", "zero-sample figure"],
    ["Could not read the chain: timeout", "a read failed"],
    ["PLANNER_NOT_CONFIGURED", "error code shown"],
  ])("flags %s", (text, why) => {
    expect(textFindings(text).join(" ")).toContain(why);
  });

  it("names the evidence file by the run's UTC time", () => {
    expect(evidenceName(new Date("2026-12-03T05:01:02.345Z"))).toBe("judge-audit-2026-12-03T05-01-02Z.json");
  });
});
