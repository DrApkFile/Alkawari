import { describe, expect, it } from "vitest";
import { csvCell, delta, median, summarise } from "../latency/stats.ts";

describe("latency stats", () => {
  it("measures in milliseconds when both blocks carry timestampMs", () => {
    expect(delta({ seconds: 10n, ms: 10_600n }, { seconds: 11n, ms: 11_800n })).toEqual({ ms: 1200, resolution: "ms" });
  });

  it("falls back to whole seconds when either block has no timestampMs, and keeps a negative delta as measured", () => {
    expect(delta({ seconds: 10n, ms: 10_600n }, { seconds: 12n, ms: null })).toEqual({ ms: 2000, resolution: "s" });
    expect(delta({ seconds: 10n, ms: 10_600n }, { seconds: 9n, ms: null })).toEqual({ ms: -1000, resolution: "s" });
  });

  it("takes the middle value, or the mean of the two middle values for an even count", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1200, 1000, 1200, 1000])).toBe(1100);
    expect(() => median([])).toThrow();
  });

  it("reports n, median, range and second resolution if any value is in seconds", () => {
    expect(summarise([{ ms: 1000, resolution: "s" }, { ms: 3000, resolution: "ms" }, { ms: 2000, resolution: "s" }])).toEqual({
      n: 3, medianMs: 2000, minMs: 1000, maxMs: 3000, resolution: "s",
    });
  });

  it("writes a missing value as a dash, never as zero", () => {
    expect(csvCell(null)).toBe("—");
    expect(csvCell(0)).toBe("0");
    expect(csvCell("a,b")).toBe("\"a,b\"");
  });
});
