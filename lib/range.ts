import { addDays } from "@/lib/dates";
import type { Point } from "@/lib/transform";

export const RANGES = [
  ["1m", "1M", 31],
  ["3m", "3M", 92],
  ["6m", "6M", 183],
  ["1y", "1Y", 366],
  ["2y", "2Y", 731],
  ["5y", "5Y", 1826],
  ["10y", "10Y", 3653],
  ["max", "Max", 0],
] as const;

export type RangeKey = (typeof RANGES)[number][0];

export function rangeStart(end: string, range: RangeKey): string | null {
  const spec = RANGES.find((item) => item[0] === range);
  if (!spec || spec[2] === 0) return null;
  return addDays(end, -spec[2]);
}

export function latestPointDate(groups: readonly (readonly Point[])[]): string | null {
  let latest: string | null = null;
  for (const points of groups) {
    const date = points.length > 0 ? points[points.length - 1][0] : null;
    if (date && (latest == null || date > latest)) latest = date;
  }
  return latest;
}

export function filterPoints(points: readonly Point[], range: RangeKey, end: string | null): Point[] {
  if (range === "max" || !end) return [...points];
  const start = rangeStart(end, range);
  if (!start) return [...points];
  return points.filter((point) => point[0] >= start && point[0] <= end);
}
