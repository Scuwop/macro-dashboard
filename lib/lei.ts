import type { Observation } from "@/lib/csv";
import { shiftMonth } from "@/lib/dates";

export type LeiRow = {
  id: string;
  label: string;
  series: string;
  treatment: string;
  z: number | null;
  asOf: string | null;
};

type MonthPoint = { month: string; value: number };

const MIN_Z = 60;
const MIN_COMPONENTS = 4;

function byMonth(series: readonly Observation[]): MonthPoint[] {
  const map = new Map<string, number>();
  for (const point of series) map.set(point.date.slice(0, 7), point.value);
  return [...map.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([month, value]) => ({ month, value }));
}

function sixMonthChange(
  series: readonly MonthPoint[],
  kind: "percent" | "difference",
  invert = false,
): MonthPoint[] {
  const map = new Map(series.map((point) => [point.month, point.value]));
  const result: MonthPoint[] = [];
  for (const point of series) {
    const previous = map.get(shiftMonth(point.month, -6));
    if (previous == null) continue;
    let value: number;
    if (kind === "difference") {
      value = point.value - previous;
    } else {
      if (previous === 0) continue;
      value = (point.value / previous - 1) * 100;
    }
    if (invert) value *= -1;
    if (!Number.isFinite(value)) continue;
    result.push({ month: point.month, value });
  }
  return result;
}

/** Expanding-window z-score. Mean and sample standard deviation use data through this month only. */
export function expandingZ(series: readonly MonthPoint[], minimum = MIN_Z): MonthPoint[] {
  const result: MonthPoint[] = [];
  let sum = 0;
  let sumSquares = 0;
  for (let index = 0; index < series.length; index += 1) {
    const value = series[index].value;
    sum += value;
    sumSquares += value * value;
    const count = index + 1;
    if (count < minimum) continue;
    const mean = sum / count;
    const variance = (sumSquares - (sum * sum) / count) / (count - 1);
    if (variance <= 1e-12) continue;
    result.push({ month: series[index].month, value: (value - mean) / Math.sqrt(variance) });
  }
  return result;
}

type ComponentSpec = {
  id: string;
  label: string;
  series: string;
  treatment: string;
  values: MonthPoint[];
};

function latestZ(series: readonly MonthPoint[]): { z: number; month: string } | null {
  const last = series.at(-1);
  return last ? { z: last.value, month: last.month } : null;
}

/**
 * Equal-weight stand-in for a Conference Board-style leading index.
 * The Board's LEI is not on FRED. This is not that index.
 */
export function leiProxy(input: {
  hours: readonly Observation[];
  claims: readonly Observation[];
  permits: readonly Observation[];
  orders: readonly Observation[];
  equities: readonly Observation[];
  sentiment: readonly Observation[];
  spread: readonly Observation[];
}): { history: Observation[]; rows: LeiRow[] } {
  const specs: ComponentSpec[] = [
    {
      id: "hours",
      label: "Manufacturing hours",
      series: "AWHMAN",
      treatment: "6-month change in hours",
      values: expandingZ(sixMonthChange(byMonth(input.hours), "difference")),
    },
    {
      id: "claims",
      label: "Initial claims",
      series: "ICSA",
      treatment: "6-month percent change, sign flipped",
      values: expandingZ(sixMonthChange(byMonth(input.claims), "percent", true)),
    },
    {
      id: "permits",
      label: "Building permits",
      series: "PERMIT",
      treatment: "6-month percent change",
      values: expandingZ(sixMonthChange(byMonth(input.permits), "percent")),
    },
    {
      id: "orders",
      label: "Consumer-goods orders",
      series: "ACOGNO",
      treatment: "6-month percent change",
      values: expandingZ(sixMonthChange(byMonth(input.orders), "percent")),
    },
    {
      id: "equities",
      label: "S&P 500",
      series: "SP500",
      treatment: "6-month percent change",
      values: expandingZ(sixMonthChange(byMonth(input.equities), "percent")),
    },
    {
      id: "sentiment",
      label: "Consumer sentiment",
      series: "UMCSENT",
      treatment: "6-month change in the index",
      values: expandingZ(sixMonthChange(byMonth(input.sentiment), "difference")),
    },
    {
      id: "spread",
      label: "10-year minus 3-month",
      series: "DGS10, DGS3MO",
      treatment: "z-score of the spread level, not its change",
      values: expandingZ(byMonth(input.spread)),
    },
  ];

  const maps = specs.map((spec) => new Map(spec.values.map((point) => [point.month, point.value])));
  const months = new Set<string>();
  for (const spec of specs) for (const point of spec.values) months.add(point.month);

  const history: Observation[] = [];
  for (const month of [...months].sort()) {
    const values: number[] = [];
    for (const map of maps) {
      const value = map.get(month);
      if (value != null) values.push(value);
    }
    if (values.length < MIN_COMPONENTS) continue;
    const composite = values.reduce((sum, value) => sum + value, 0) / values.length;
    history.push({ date: `${month}-01`, value: composite });
  }

  const rows: LeiRow[] = specs.map((spec) => {
    const latest = latestZ(spec.values);
    return {
      id: spec.id,
      label: spec.label,
      series: spec.series,
      treatment: spec.treatment,
      z: latest ? latest.z : null,
      asOf: latest ? `${latest.month}-01` : null,
    };
  });

  return { history, rows };
}

export const LEI_MIN_COMPONENTS = MIN_COMPONENTS;
export const LEI_Z_BURN_IN = MIN_Z;
