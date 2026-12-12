import type { Observation } from "@/lib/csv";
import { addMonths, endOfMonth, monthKey } from "@/lib/dates";
import type { Span } from "@/lib/spreads";

export type Point = [string, number];

export function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function lastObservation(series: readonly Observation[]): Observation | null {
  return series.length > 0 ? series[series.length - 1] : null;
}

export function valueOnOrBefore(
  series: readonly Observation[],
  isoDate: string,
): Observation | null {
  let found: Observation | null = null;
  for (const point of series) {
    if (point.date <= isoDate) found = point;
    else break;
  }
  return found;
}

export function changeOverDays(
  series: readonly Observation[],
  days: number,
): { latest: Observation; prior: Observation; delta: number } | null {
  const latest = lastObservation(series);
  if (!latest) return null;
  const [year, month, day] = latest.date.split("-").map(Number);
  const priorDate = new Date(Date.UTC(year, month - 1, day));
  priorDate.setUTCDate(priorDate.getUTCDate() - days);
  const prior = valueOnOrBefore(series, priorDate.toISOString().slice(0, 10));
  if (!prior || prior.date === latest.date) return null;
  return { latest, prior, delta: latest.value - prior.value };
}

export function priorObservation(
  series: readonly Observation[],
): { latest: Observation; prior: Observation; delta: number } | null {
  if (series.length < 2) return null;
  const latest = series[series.length - 1];
  const prior = series[series.length - 2];
  return { latest, prior, delta: latest.value - prior.value };
}

/** Walk back to the last print that is not equal to the latest value. */
export function priorDifferentValue(
  series: readonly Observation[],
): { latest: Observation; prior: Observation; delta: number } | null {
  const latest = lastObservation(series);
  if (!latest) return null;
  for (let index = series.length - 2; index >= 0; index -= 1) {
    if (series[index].value !== latest.value) {
      return { latest, prior: series[index], delta: latest.value - series[index].value };
    }
  }
  return null;
}

export function lookupByDate(
  series: readonly Observation[],
  isoDate: string,
): number | null {
  for (const point of series) {
    if (point.date === isoDate) return point.value;
  }
  return null;
}

export function percentFromLag(
  series: readonly Observation[],
  lagMonths: number,
): Observation[] {
  const byDate = new Map(series.map((point) => [point.date, point.value]));
  const result: Observation[] = [];
  for (const point of series) {
    const previous = byDate.get(addMonths(point.date, -lagMonths));
    if (previous == null || previous === 0 || point.value <= 0) continue;
    result.push({ date: point.date, value: (point.value / previous - 1) * 100 });
  }
  return result;
}

/** Compound a lag into an annual rate. A 3-month CPI change uses periodsPerYear = 4. */
export function annualizedFromLag(
  series: readonly Observation[],
  lagMonths: number,
  periodsPerYear: number,
): Observation[] {
  const byDate = new Map(series.map((point) => [point.date, point.value]));
  const result: Observation[] = [];
  for (const point of series) {
    const previous = byDate.get(addMonths(point.date, -lagMonths));
    if (previous == null || previous <= 0 || point.value <= 0) continue;
    result.push({
      date: point.date,
      value: (Math.pow(point.value / previous, periodsPerYear) - 1) * 100,
    });
  }
  return result;
}

export function differenceFromLag(
  series: readonly Observation[],
  lagMonths: number,
): Observation[] {
  const byDate = new Map(series.map((point) => [point.date, point.value]));
  const result: Observation[] = [];
  for (const point of series) {
    const previous = byDate.get(addMonths(point.date, -lagMonths));
    if (previous == null) continue;
    result.push({ date: point.date, value: point.value - previous });
  }
  return result;
}

export function trailingAverage(
  series: readonly Observation[],
  window: number,
): Observation[] {
  if (window < 1) return [];
  const result: Observation[] = [];
  let sum = 0;
  for (let index = 0; index < series.length; index += 1) {
    sum += series[index].value;
    if (index >= window) sum -= series[index - window].value;
    if (index >= window - 1) {
      result.push({ date: series[index].date, value: sum / window });
    }
  }
  return result;
}

export function monthAverage(series: readonly Observation[]): Observation[] {
  const buckets = new Map<string, { sum: number; count: number }>();
  for (const point of series) {
    const key = monthKey(point.date);
    const bucket = buckets.get(key) ?? { sum: 0, count: 0 };
    bucket.sum += point.value;
    bucket.count += 1;
    buckets.set(key, bucket);
  }
  return [...buckets.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, bucket]) => ({ date: `${key}-01`, value: bucket.sum / bucket.count }));
}

export function monthLast(series: readonly Observation[]): Observation[] {
  const buckets = new Map<string, number>();
  for (const point of series) buckets.set(monthKey(point.date), point.value);
  return [...buckets.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => ({ date: `${key}-01`, value }));
}

export function toPoints(series: readonly Observation[], digits: number): Point[] {
  return series.map((point) => [point.date, roundTo(point.value, digits)]);
}

/**
 * Keep the recent tail at native frequency and collapse older history to month-ends
 * so a long daily series stays small enough to ship to the browser.
 */
export function thinSeries(
  series: readonly Observation[],
  digits: number,
  tail = 1000,
): Point[] {
  if (series.length <= tail + 400) return toPoints(series, digits);
  const head = series.slice(0, -tail);
  const recent = series.slice(-tail);
  const monthly: Observation[] = [];
  let month = "";
  let last: Observation | null = null;
  for (const point of head) {
    const key = monthKey(point.date);
    if (month && key !== month && last) monthly.push(last);
    month = key;
    last = point;
  }
  if (last && monthKey(last.date) !== monthKey(recent[0].date)) monthly.push(last);
  return toPoints([...monthly, ...recent], digits);
}

export function flagSpans(series: readonly Observation[], flag = 1): Span[] {
  const spans: Span[] = [];
  let start: string | null = null;
  let end: string | null = null;
  for (const point of series) {
    if (point.value === flag) {
      if (start == null) start = point.date;
      end = point.date;
      continue;
    }
    if (start != null && end != null) {
      spans.push({ start, end: endOfMonth(end) });
      start = null;
      end = null;
    }
  }
  if (start != null && end != null) spans.push({ start, end: endOfMonth(end) });
  return spans;
}

export function mapByMonth(series: readonly Observation[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const point of series) map.set(monthKey(point.date), point.value);
  return map;
}
