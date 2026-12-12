import { describe, expect, it } from "vitest";
import { isSahmTriggered, sahmRule, SAHM_THRESHOLD } from "@/lib/sahm";

describe("sahm rule", () => {
  it("is zero when unemployment is flat", () => {
    const values = sahmRule(Array.from({ length: 24 }, () => 4));
    expect(values.slice(0, 13).every((value) => value == null)).toBe(true);
    expect(values[13]).toBe(0);
    expect(values[23]).toBe(0);
    expect(isSahmTriggered(values[23] ?? 0)).toBe(false);
  });

  it("stays zero while the rate is falling, because the current average is the low", () => {
    const unemployment = Array.from({ length: 24 }, (_, index) => 6 - index * 0.1);
    const values = sahmRule(unemployment);
    expect(values[23]).toBe(0);
  });

  it("measures the 3-month average against its low in the prior 12 months", () => {
    const unemployment = Array.from({ length: 18 }, () => 4);
    unemployment[15] = 5;
    unemployment[16] = 5;
    unemployment[17] = 5;

    const values = sahmRule(unemployment);
    expect(values[14]).toBe(0);
    expect(values[15]).toBeCloseTo((4 + 4 + 5) / 3 - 4, 10);
    expect(values[17]).toBeCloseTo(1, 10);
    expect(isSahmTriggered(values[15] ?? 0)).toBe(false);
    expect(isSahmTriggered(values[17] ?? 0)).toBe(true);
    expect(SAHM_THRESHOLD).toBe(0.5);
  });

  it("does not use a low that sits outside the 12-month window", () => {
    const unemployment = Array.from({ length: 30 }, () => 5);
    unemployment[0] = 1;
    unemployment[1] = 1;
    unemployment[2] = 1;
    for (let index = 20; index < 30; index += 1) unemployment[index] = 5.2;
    const values = sahmRule(unemployment);
    expect(values[29]).toBeLessThan(0.5);
    expect(values[29]).toBeGreaterThan(0);
  });
});
