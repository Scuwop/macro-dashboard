import type { Observation } from "@/lib/csv";

export type Span = {
  start: string;
  end: string;
};

/** Long yield minus short yield, matched on the observation date. */
export function spread(
  longRate: readonly Observation[],
  shortRate: readonly Observation[],
): Observation[] {
  const shortByDate = new Map(shortRate.map((point) => [point.date, point.value]));
  const result: Observation[] = [];

  for (const point of longRate) {
    const short = shortByDate.get(point.date);
    if (short == null || !Number.isFinite(short) || !Number.isFinite(point.value)) continue;
    result.push({ date: point.date, value: point.value - short });
  }

  return result;
}

export function isInverted(value: number): boolean {
  return value < 0;
}

/** Consecutive observations below zero. A non-negative print ends the span. */
export function inversionSpans(series: readonly Observation[]): Span[] {
  const spans: Span[] = [];
  let start: string | null = null;
  let end: string | null = null;

  for (const point of series) {
    if (point.value < 0) {
      if (start == null) start = point.date;
      end = point.date;
      continue;
    }
    if (start != null && end != null) {
      spans.push({ start, end });
      start = null;
      end = null;
    }
  }

  if (start != null && end != null) spans.push({ start, end });
  return spans;
}

export function trailingInversion(series: readonly Observation[]): {
  inverted: boolean;
  observations: number;
} {
  let observations = 0;
  for (let index = series.length - 1; index >= 0; index -= 1) {
    if (series[index].value < 0) observations += 1;
    else break;
  }
  return { inverted: observations > 0, observations };
}
