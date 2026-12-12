/**
 * Sahm rule.
 *
 * The indicator is the 3-month moving average of the unemployment rate
 * minus the lowest 3-month average over the 12 months ending this month
 * (the window includes the current month). Claudia Sahm's threshold is
 * 0.50 percentage points.
 *
 * Values before the window is full are null. A flat or falling rate is 0,
 * because the current average is the minimum.
 */
export const SAHM_THRESHOLD = 0.5;

export function threeMonthAverage(unemployment: readonly number[]): (number | null)[] {
  return unemployment.map((_, index) => {
    if (index < 2) return null;
    const recent = [
      unemployment[index],
      unemployment[index - 1],
      unemployment[index - 2],
    ];
    if (!recent.every((value) => Number.isFinite(value))) return null;
    return (recent[0] + recent[1] + recent[2]) / 3;
  });
}

export function sahmRule(unemployment: readonly number[]): (number | null)[] {
  const average = threeMonthAverage(unemployment);
  return average.map((current, index) => {
    if (current == null || index < 13) return null;
    let low = Infinity;
    for (let cursor = index - 11; cursor <= index; cursor += 1) {
      const value = average[cursor];
      if (value == null) return null;
      if (value < low) low = value;
    }
    return current - low;
  });
}

export function isSahmTriggered(value: number, threshold = SAHM_THRESHOLD): boolean {
  return Number.isFinite(value) && value >= threshold;
}
