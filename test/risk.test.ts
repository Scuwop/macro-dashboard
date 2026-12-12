import { describe, expect, it } from "vitest";
import { annualizedFromLag, percentFromLag } from "@/lib/transform";
import {
  curveScore,
  CURVE_CALM,
  CURVE_STRESSED,
  leiScore,
  oecdScore,
  recessionRisk,
  sahmScore,
} from "@/lib/risk";
import { assemble } from "@/lib/assemble";
import { nextMeeting } from "@/lib/fomc";

describe("inflation transforms", () => {
  const index = [
    { date: "2023-01-01", value: 100 },
    { date: "2023-04-01", value: 101 },
    { date: "2023-10-01", value: 102 },
    { date: "2024-01-01", value: 103 },
  ];

  it("computes year-over-year and a 3-month annualized rate", () => {
    const yoy = percentFromLag(index, 12);
    expect(yoy).toHaveLength(1);
    expect(yoy[0].date).toBe("2024-01-01");
    expect(yoy[0].value).toBeCloseTo(3, 8);
    const annualized = annualizedFromLag(index, 3, 4);
    expect(annualized[0].date).toBe("2023-04-01");
    expect(annualized[0].value).toBeCloseTo((Math.pow(1.01, 4) - 1) * 100, 8);
  });
});

describe("recession risk", () => {
  it("maps the published anchors of each pillar", () => {
    expect(sahmScore(0)).toBe(0);
    expect(sahmScore(0.5)).toBe(100);
    expect(sahmScore(2)).toBe(100);
    expect(curveScore(CURVE_CALM)).toBe(0);
    expect(curveScore(CURVE_STRESSED)).toBe(100);
    expect(curveScore(0.25)).toBeGreaterThan(40);
    expect(curveScore(0.25)).toBeLessThan(60);
    expect(leiScore(0.4)).toBe(0);
    expect(leiScore(-1.5)).toBeCloseTo(100, 8);
    expect(oecdScore(101, 0.4)).toBe(0);
    expect(oecdScore(98, -0.6)).toBeCloseTo(100, 8);
  });

  it("renormalizes weights when a pillar is missing", () => {
    const calm = recessionRisk({
      sahm: 0,
      spread10y2y: CURVE_CALM,
      spread10y3m: CURVE_CALM,
      oecdLevel: 101,
      oecdChange6m: 0.4,
      leiZ: 0.4,
    });
    expect(calm.score).toBe(0);
    expect(calm.label).toBe("Low");

    const stressed = recessionRisk({
      sahm: 0.5,
      spread10y2y: null,
      spread10y3m: null,
      oecdLevel: null,
      oecdChange6m: null,
      leiZ: null,
    });
    expect(stressed.score).toBe(100);
    expect(stressed.parts).toHaveLength(1);
    expect(stressed.parts[0].weight).toBe(1);

    const partial = recessionRisk({
      sahm: 0,
      spread10y2y: CURVE_STRESSED,
      spread10y3m: CURVE_STRESSED,
      oecdLevel: null,
      oecdChange6m: null,
      leiZ: null,
    });
    const weight = partial.parts.reduce((sum, part) => sum + part.weight, 0);
    expect(weight).toBeCloseTo(1, 8);
    expect(partial.score).toBeGreaterThan(40);
    expect(partial.label === "Moderate" || partial.label === "Elevated").toBe(true);
  });
});

describe("dashboard assembly", () => {
  it("threads the Sahm rule, spreads, and the next FOMC date", () => {
    const unemployment = Array.from({ length: 20 }, (_, index) => ({
      date: `2024-${String((index % 12) + 1).padStart(2, "0")}-01`,
      value: 4,
    }));
    unemployment.forEach((point, index) => {
      const month = (index % 12) + 1;
      const year = 2024 + Math.floor(index / 12);
      point.date = `${year}-${String(month).padStart(2, "0")}-01`;
    });

    const model = assemble({
      table: {
        UNRATE: unemployment,
        DGS10: [
          { date: "2026-12-09", value: 5 },
          { date: "2026-12-10", value: 4.9 },
        ],
        DGS2: [
          { date: "2026-12-09", value: 4.2 },
          { date: "2026-12-10", value: 4.2 },
        ],
        DGS3MO: [
          { date: "2026-12-09", value: 4.3 },
          { date: "2026-12-10", value: 4.4 },
        ],
      },
      source: "live",
      warnings: [],
      today: "2026-12-12",
      fetchedAt: "2026-12-12T18:00:00.000Z",
      snapshotGeneratedAt: null,
    });

    expect(model.sahm.latest).toBe(0);
    expect(model.sahm.triggered).toBe(false);
    expect(model.spreadStats.find((stat) => stat.id === "10Y2Y")?.value).toBeCloseTo(0.7, 8);
    expect(model.spreadStats.find((stat) => stat.id === "10Y3M")?.value).toBeCloseTo(0.5, 8);
    expect(model.nextFomc?.end).toBe("2027-01-27");
    expect(nextMeeting("2026-12-09")?.end).toBe("2026-12-09");
    expect(nextMeeting("2026-12-10")?.end).toBe("2027-01-27");
    expect(model.risk.score).toBeGreaterThanOrEqual(0);
    expect(model.risk.score).toBeLessThanOrEqual(100);
  });
});
