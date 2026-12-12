import type { Span } from "@/lib/spreads";
import type { Point } from "@/lib/transform";

export type SeriesColor = "accent" | "c2" | "c3" | "c4";

export type Line = {
  id: string;
  label: string;
  color: SeriesColor;
  points: Point[];
  dashed?: boolean;
};

export type WeekMove = {
  id: string;
  label: string;
  delta: string;
  value: string;
  detail: string;
  emphasis: boolean;
};

export type Metric = {
  id: string;
  label: string;
  value: string;
  unit: string;
  change: string | null;
  changeHint: string;
  asOf: string;
};

export type TenorRow = {
  tenor: string;
  series: string;
  value: number | null;
  weekBp: number | null;
};

export type CurveLine = {
  id: string;
  label: string;
  date: string;
  color: SeriesColor;
  values: (number | null)[];
};

export type InflationRow = {
  id: string;
  label: string;
  series: string;
  asOf: string | null;
  yoy: number | null;
  ann3m: number | null;
};

export type LaborStat = {
  id: string;
  label: string;
  value: string;
  hint: string;
  asOf: string | null;
  series: string;
};

export type SpreadStat = {
  id: string;
  label: string;
  series: string;
  value: number | null;
  asOf: string | null;
  inverted: boolean;
  businessDays: number;
};

export type RiskPartView = {
  id: string;
  label: string;
  weight: number;
  score: number;
  detail: string;
};

export type LeiRowView = {
  id: string;
  label: string;
  series: string;
  treatment: string;
  z: number | null;
  asOf: string | null;
};

export type FomcView = {
  start: string;
  end: string;
  sep: boolean;
  note?: string;
  past: boolean;
  days: number | null;
};

export type DashboardModel = {
  source: "live" | "mixed" | "snapshot";
  fetchedAt: string;
  today: string;
  asOf: string | null;
  snapshotGeneratedAt: string | null;
  warnings: string[];
  nextFomc: FomcView | null;
  schedule: FomcView[];
  week: WeekMove[];
  metrics: Metric[];
  tenors: TenorRow[];
  tenorLabels: string[];
  funds: Line[];
  fundsBand: { low: Point[]; high: Point[] } | null;
  yields: Line[];
  curve: CurveLine[];
  spreads: Line[];
  spreadStats: SpreadStat[];
  recessions: Span[];
  inversions10y3m: Span[];
  inflationRows: InflationRow[];
  inflationYoy: Line[];
  inflationAnn: Line[];
  breakeven: Line[];
  unemployment: Line[];
  payrolls: Point[];
  claims: Line[];
  gdp: Point[];
  laborStats: LaborStat[];
  sahm: {
    latest: number | null;
    triggered: boolean;
    asOf: string | null;
    points: Point[];
  };
  leiRows: LeiRowView[];
  lei: Point[];
  oecd: Point[];
  oecdLatest: { value: number | null; asOf: string | null; change6m: number | null };
  risk: {
    score: number;
    label: string;
    parts: RiskPartView[];
    note: string;
  };
  riskHistory: Point[];
};
