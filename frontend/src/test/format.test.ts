import { describe, expect, it } from "vitest";
import {
  EM_DASH,
  computeDuration,
  formatCount,
  formatDuration,
  formatPercent,
  formatRate,
  formatValue,
} from "@/lib/format";

describe("formatRate", () => {
  it("renders an em dash for undefined denominators", () => {
    expect(formatRate(null)).toBe(EM_DASH);
    expect(formatRate(undefined)).toBe(EM_DASH);
    expect(formatRate(Number.NaN)).toBe(EM_DASH);
  });

  it("formats ratios as trimmed percentages", () => {
    expect(formatRate(0)).toBe("0%");
    expect(formatRate(0.5)).toBe("50%");
    expect(formatRate(0.876)).toBe("87.6%");
    expect(formatRate(1)).toBe("100%");
  });

  it("treats values above 1 as already being percentages", () => {
    expect(formatRate(87.5)).toBe("87.5%");
  });
});

describe("formatPercent", () => {
  it("formats percentage-scale values", () => {
    expect(formatPercent(42.5)).toBe("42.5%");
    expect(formatPercent(0)).toBe("0%");
    expect(formatPercent(null)).toBe(EM_DASH);
  });
});

describe("formatDuration", () => {
  it("formats milliseconds, seconds, and minutes", () => {
    expect(formatDuration(0)).toBe("0ms");
    expect(formatDuration(45)).toBe("45ms");
    expect(formatDuration(1234)).toBe("1.2s");
    expect(formatDuration(12_300)).toBe("12s");
    expect(formatDuration(65_000)).toBe("1m 05s");
  });

  it("never prints NaN for missing durations", () => {
    expect(formatDuration(null)).toBe(EM_DASH);
    expect(formatDuration(undefined)).toBe(EM_DASH);
    expect(formatDuration(Number.NaN)).toBe(EM_DASH);
    expect(formatDuration(-5)).toBe(EM_DASH);
  });
});

describe("formatCount", () => {
  it("formats counts and null placeholders", () => {
    expect(formatCount(null)).toBe(EM_DASH);
    expect(formatCount(Number.NaN)).toBe(EM_DASH);
    expect(formatCount(0)).toBe("0");
  });
});

describe("formatValue", () => {
  it("never renders undefined or null", () => {
    expect(formatValue(undefined)).toBe(EM_DASH);
    expect(formatValue(null)).toBe(EM_DASH);
    expect(formatValue(Number.NaN)).toBe(EM_DASH);
    expect(formatValue(true)).toBe("Yes");
    expect(formatValue(false)).toBe("No");
    expect(formatValue("hello")).toBe("hello");
    expect(formatValue([])).toBe(EM_DASH);
  });
});

describe("computeDuration", () => {
  it("returns null when a timestamp is missing or invalid", () => {
    expect(computeDuration("2026-01-01T00:00:00Z", null)).toBeNull();
    expect(computeDuration(null, "2026-01-01T00:00:00Z")).toBeNull();
    expect(computeDuration("nope", "2026-01-01T00:00:00Z")).toBeNull();
  });

  it("computes the difference in milliseconds", () => {
    expect(
      computeDuration("2026-01-01T00:00:00.000Z", "2026-01-01T00:00:01.250Z"),
    ).toBe(1250);
  });
});
