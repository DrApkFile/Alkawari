import { describe, expect, it } from "vitest";
import { ruleDot } from "../src/lib/ruleDot.ts";

const OWNER = "0x2B40C3271B664f096D888569577dA82bFF6Cf234";
const base = { cancelled: false, paused: false, expiresAt: 2_000n, owner: OWNER } as const;

describe("sidebar status dot from the chain's rule and the chain's time", () => {
  it("shows cancelled before expiry, expiry once chain time reaches expiresAt, otherwise active or paused", () => {
    expect(ruleDot({ ...base, cancelled: true }, 5_000n)).toBe("cancelled");
    expect(ruleDot(base, 2_000n)).toBe("expired");
    expect(ruleDot(base, 1_999n)).toBe("active");
    expect(ruleDot({ ...base, paused: true }, 1_000n)).toBe("paused");
    expect(ruleDot({ ...base, expiresAt: 0n }, 9_999_999n)).toBe("active");
  });
});
