import { describe, expect, it } from "vitest";
import { inversionSpans, isInverted, spread, trailingInversion } from "@/lib/spreads";

describe("spreads", () => {
  const tenYear = [
    { date: "2024-01-02", value: 4 },
    { date: "2024-01-03", value: 3.8 },
    { date: "2024-01-04", value: 3.7 },
    { date: "2024-01-05", value: 3.9 },
    { date: "2024-01-08", value: 3.6 },
  ];
  const twoYear = [
    { date: "2024-01-02", value: 4.2 },
    { date: "2024-01-03", value: 4.1 },
    { date: "2024-01-05", value: 3.8 },
    { date: "2024-01-08", value: 3.9 },
  ];

  it("subtracts the short rate on matching dates and skips holes", () => {
    const result = spread(tenYear, twoYear);
    expect(result.map((point) => point.date)).toEqual([
      "2024-01-02",
      "2024-01-03",
      "2024-01-05",
      "2024-01-08",
    ]);
    expect(result.map((point) => point.value)).toEqual([
      expect.closeTo(-0.2, 10),
      expect.closeTo(-0.3, 10),
      expect.closeTo(0.1, 10),
      expect.closeTo(-0.3, 10),
    ]);
  });

  it("flags an inversion only when the spread is below zero", () => {
    expect(isInverted(-0.01)).toBe(true);
    expect(isInverted(0)).toBe(false);
    expect(isInverted(0.14)).toBe(false);
  });

  it("builds inversion spans and splits them on a non-negative print", () => {
    const series = spread(tenYear, twoYear);
    expect(inversionSpans(series)).toEqual([
      { start: "2024-01-02", end: "2024-01-03" },
      { start: "2024-01-08", end: "2024-01-08" },
    ]);
    expect(trailingInversion(series)).toEqual({ inverted: true, observations: 1 });
  });

  it("reports a clear curve when the latest prints are positive", () => {
    const series = [
      { date: "2024-01-02", value: -0.4 },
      { date: "2024-01-03", value: 0.1 },
      { date: "2024-01-04", value: 0.2 },
    ];
    expect(trailingInversion(series).inverted).toBe(false);
    expect(inversionSpans(series)).toEqual([{ start: "2024-01-02", end: "2024-01-02" }]);
  });
});
