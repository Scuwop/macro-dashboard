"use client";

import { useMemo, useState, type PointerEvent, type ReactNode } from "react";
import { formatAxis, formatDate, formatMonth } from "@/lib/format";
import type { Line } from "@/lib/model";
import { filterPoints, latestPointDate, RANGES, type RangeKey } from "@/lib/range";
import type { Point } from "@/lib/transform";

const COLOR = {
  accent: "var(--accent)",
  c2: "var(--c2)",
  c3: "var(--c3)",
  c4: "var(--c4)",
} as const;

const VIEW_W = 640;
const VIEW_H = 240;
const PAD = { top: 10, right: 6, bottom: 10, left: 6 };

export type Shade = { start: string; end: string; tone: "recession" | "inversion" };
export type Guide = { value: number; label: string };

type ShellProps = {
  title: string;
  titleId: string;
  description: string;
  source: string;
  range: RangeKey;
  onRange: (range: RangeKey) => void;
  controls?: ReactNode;
  summary: string;
  children: ReactNode;
  table: ReactNode;
};

function ChartShell({
  title,
  titleId,
  description,
  source,
  range,
  onRange,
  controls,
  summary,
  children,
  table,
}: ShellProps) {
  return (
    <article className="desk-card" aria-labelledby={titleId}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h3 id={titleId} className="font-display text-2xl tracking-tight">
            {title}
          </h3>
          <p className="mt-1 max-w-xl text-sm text-muted">{description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {controls}
          <div role="radiogroup" aria-label={`Range for ${title}`} className="flex flex-wrap gap-1">
            {RANGES.map(([key, label]) => {
              const selected = range === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onRange(key)}
                  className={`min-h-11 min-w-11 rounded-full border px-2.5 text-sm ${
                    selected ? "border-accent text-fg" : "border-transparent text-muted hover:border-border"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <p className="sr-only">{summary}</p>
      <div className="mt-4">{children}</div>
      <p className="mt-3 text-xs text-muted">
        FRED: <span className="text-fg">{source}</span>
      </p>
      {table}
    </article>
  );
}

function RangeTable({
  caption,
  dates,
  columns,
  unit,
}: {
  caption: string;
  dates: string[];
  columns: { id: string; label: string; points: Point[] }[];
  unit: string;
}) {
  return (
    <details className="mt-3">
      <summary className="text-xs text-muted">Data table</summary>
      <div className="mt-2 overflow-x-auto">
        <table className="num-table">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              {columns.map((column) => (
                <th key={column.id} scope="col">
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {dates.map((date) => (
              <tr key={date}>
                <th scope="row">{formatDate(date)}</th>
                {columns.map((column) => {
                  const point = column.points.find((item) => item[0] === date);
                  return <td key={column.id}>{point ? `${formatAxis(point[1])}${unit}` : "—"}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function sampleDates(points: Point[], count = 8): string[] {
  if (points.length === 0) return [];
  if (points.length <= count) return points.map((point) => point[0]);
  const dates: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const cursor = Math.round((index * (points.length - 1)) / (count - 1));
    dates.push(points[cursor][0]);
  }
  return [...new Set(dates)];
}

function extent(values: number[], extras: number[], includeZero: boolean) {
  const finite = values.filter((value) => Number.isFinite(value));
  if (finite.length === 0) return { min: 0, max: 1 };
  let min = Math.min(...finite, ...extras.filter((value) => Number.isFinite(value)));
  let max = Math.max(...finite, ...extras.filter((value) => Number.isFinite(value)));
  if (includeZero) {
    min = Math.min(min, 0);
    max = Math.max(max, 0);
  }
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const pad = (max - min) * 0.08;
  return { min: min - pad, max: max + pad };
}

function timeOf(iso: string): number {
  return Date.parse(`${iso}T00:00:00Z`);
}

type Hover = { pct: number; date: string; rows: { label: string; value: string; color: string }[] };

export function LineChart({
  title,
  titleId,
  description,
  source,
  series,
  band = null,
  bandLabel = "Target range",
  shades = [],
  guides = [],
  includeZero = false,
  defaultRange = "5y",
  unit = "",
  controls,
}: {
  title: string;
  titleId: string;
  description: string;
  source: string;
  series: Line[];
  band?: { low: Point[]; high: Point[] } | null;
  bandLabel?: string;
  shades?: Shade[];
  guides?: Guide[];
  includeZero?: boolean;
  defaultRange?: RangeKey;
  unit?: string;
  controls?: ReactNode;
}) {
  const [range, setRange] = useState<RangeKey>(defaultRange);
  const [hover, setHover] = useState<Hover | null>(null);
  const end = useMemo(
    () => latestPointDate([...series.map((item) => item.points), band?.low ?? [], band?.high ?? []]),
    [series, band],
  );
  const visible = useMemo(
    () =>
      series
        .map((item) => ({ ...item, points: filterPoints(item.points, range, end) }))
        .filter((item) => item.points.length > 0),
    [series, range, end],
  );
  const visibleBand = useMemo(() => {
    if (!band) return null;
    const low = filterPoints(band.low, range, end);
    const high = filterPoints(band.high, range, end);
    return low.length > 1 && high.length > 1 ? { low, high } : null;
  }, [band, range, end]);

  const model = useMemo(() => buildLineModel(visible, visibleBand, shades, guides, includeZero), [
    visible,
    visibleBand,
    shades,
    guides,
    includeZero,
  ]);

  const longest = visible.reduce<Point[]>((best, item) => (item.points.length > best.length ? item.points : best), []);
  const summary = visible
    .map((item) => {
      const last = item.points.at(-1);
      return last ? `${item.label} ${formatAxis(last[1])}${unit} on ${formatDate(last[0])}` : item.label;
    })
    .join(". ");

  function hoverAt(event: PointerEvent<SVGSVGElement>) {
    if (!model) return;
    const svg = event.currentTarget;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const local = point.matrixTransform(matrix.inverse());
    const ratio = (local.x - PAD.left) / (VIEW_W - PAD.left - PAD.right);
    if (ratio < 0 || ratio > 1 || model.t1 === model.t0) return;
    const time = model.t0 + ratio * (model.t1 - model.t0);
    let nearest = longest[0];
    let best = Infinity;
    for (const item of longest) {
      const distance = Math.abs(timeOf(item[0]) - time);
      if (distance < best) {
        best = distance;
        nearest = item;
      }
    }
    if (!nearest || best > 1000 * 60 * 60 * 24 * 50) {
      setHover(null);
      return;
    }
    const rows = visible.flatMap((item) => {
      let chosen: Point | null = null;
      let distance = Infinity;
      for (const candidate of item.points) {
        const gap = Math.abs(timeOf(candidate[0]) - timeOf(nearest[0]));
        if (gap < distance) {
          distance = gap;
          chosen = candidate;
        }
      }
      if (!chosen || distance > 1000 * 60 * 60 * 24 * 45) return [];
      return [{ label: item.label, value: `${formatAxis(chosen[1])}${unit}`, color: COLOR[item.color] }];
    });
    setHover({
      pct: ((timeOf(nearest[0]) - model.t0) / (model.t1 - model.t0)) * 100,
      date: nearest[0],
      rows,
    });
  }

  return (
    <ChartShell
      title={title}
      titleId={titleId}
      description={description}
      source={source}
      range={range}
      onRange={(next) => {
        setRange(next);
        setHover(null);
      }}
      controls={controls}
      summary={summary || description}
      table={
        <RangeTable
          caption={`${title}, sampled ${range} values`}
          dates={sampleDates(longest)}
          columns={visible}
          unit={unit}
        />
      }
    >
      {model ? (
        <div className="grid grid-cols-[2.8rem_1fr] gap-1">
          <div className="relative text-[0.7rem] text-muted tabular-nums">
            <span className="absolute top-[2%] right-0">{formatAxis(model.domain.max)}</span>
            <span className="absolute top-1/2 right-0 -translate-y-1/2">{formatAxis((model.domain.max + model.domain.min) / 2)}</span>
            <span className="absolute right-0 bottom-[2%]">{formatAxis(model.domain.min)}</span>
          </div>
          <div className="relative min-w-0">
            <svg
              viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
              className="block h-auto w-full touch-pan-y"
              role="img"
              aria-label={summary || title}
              onPointerMove={(event) => {
                if (event.pointerType !== "mouse") return;
                hoverAt(event);
              }}
              onPointerDown={hoverAt}
              onPointerLeave={() => setHover(null)}
            >
              <rect
                x={PAD.left}
                y={PAD.top}
                width={VIEW_W - PAD.left - PAD.right}
                height={VIEW_H - PAD.top - PAD.bottom}
                fill="none"
                stroke="var(--grid)"
              />
              <line
                x1={PAD.left}
                x2={VIEW_W - PAD.right}
                y1={(PAD.top + VIEW_H - PAD.bottom) / 2}
                y2={(PAD.top + VIEW_H - PAD.bottom) / 2}
                stroke="var(--grid)"
              />
              {model.shades.map((shade) => (
                <rect
                  key={`${shade.tone}-${shade.x}-${shade.width}`}
                  x={shade.x}
                  y={PAD.top}
                  width={shade.width}
                  height={VIEW_H - PAD.top - PAD.bottom}
                  fill={shade.tone === "recession" ? "var(--shade)" : "var(--invert-shade)"}
                />
              ))}
              {model.zeroY != null ? (
                <line
                  x1={PAD.left}
                  x2={VIEW_W - PAD.right}
                  y1={model.zeroY}
                  y2={model.zeroY}
                  stroke="var(--muted)"
                  strokeDasharray="3 3"
                />
              ) : null}
              {model.guides.map((guide) => (
                <line
                  key={guide.label}
                  x1={PAD.left}
                  x2={VIEW_W - PAD.right}
                  y1={guide.y}
                  y2={guide.y}
                  stroke="var(--c3)"
                  strokeDasharray="4 3"
                />
              ))}
              {model.band ? <path d={model.band} fill="var(--accent)" opacity="0.18" /> : null}
              {model.lines.map((line) =>
                line.points.length === 1 ? (
                  <circle key={line.id} cx={line.points[0].x} cy={line.points[0].y} r="2.5" fill={line.color} />
                ) : (
                  <path
                    key={line.id}
                    d={line.d}
                    fill="none"
                    stroke={line.color}
                    strokeWidth="1.7"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    strokeDasharray={line.dashed ? "5 4" : undefined}
                    vectorEffect="non-scaling-stroke"
                  />
                ),
              )}
              {hover ? (
                <line
                  x1={PAD.left + (hover.pct / 100) * (VIEW_W - PAD.left - PAD.right)}
                  x2={PAD.left + (hover.pct / 100) * (VIEW_W - PAD.left - PAD.right)}
                  y1={PAD.top}
                  y2={VIEW_H - PAD.bottom}
                  stroke="var(--fg)"
                  strokeOpacity="0.45"
                />
              ) : null}
            </svg>
            {hover ? (
              <div
                className="pointer-events-none absolute top-0 z-10 max-w-[12rem] rounded-xl border border-border bg-raised px-2 py-1.5 text-xs"
                style={{
                  left: `${hover.pct}%`,
                  transform: hover.pct > 65 ? "translateX(-100%)" : "translateX(0.5rem)",
                }}
              >
                <p className="text-muted">{formatDate(hover.date)}</p>
                {hover.rows.map((row) => (
                  <p key={row.label} className="tabular-nums">
                    <span style={{ color: row.color }}>{row.label}</span> {row.value}
                  </p>
                ))}
              </div>
            ) : null}
            <div className="mt-1 flex justify-between gap-3 text-xs text-muted">
              <span>{model.start ? formatMonth(model.start) : ""}</span>
              <span>{model.end ? formatMonth(model.end) : ""}</span>
            </div>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted">No observations in this range.</p>
      )}
      {visible.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {visibleBand ? (
            <li className="flex items-center gap-2">
              <span className="inline-block h-2 w-4 rounded-sm bg-accent opacity-40" />
              {bandLabel}
            </li>
          ) : null}
          {visible.map((item) => (
            <li key={item.id} className="flex items-center gap-2">
              <span
                className="inline-block h-0.5 w-4"
                style={{
                  background: COLOR[item.color],
                  borderTop: item.dashed ? `1px dashed ${COLOR[item.color]}` : undefined,
                }}
              />
              {item.label}
            </li>
          ))}
          {shades.some((shade) => shade.tone === "recession") ? (
            <li className="text-muted">Rose bands: NBER recessions</li>
          ) : null}
          {shades.some((shade) => shade.tone === "inversion") ? (
            <li className="text-muted">Amber bands: 10-year minus 3-month below zero</li>
          ) : null}
        </ul>
      ) : null}
      {model && model.guides.length > 0 ? (
        <ul className="mt-1 flex flex-wrap gap-x-4 text-xs text-muted">
          {guides.map((guide) => (
            <li key={guide.label}>Dashed gold: {guide.label}</li>
          ))}
        </ul>
      ) : null}
    </ChartShell>
  );
}

function buildLineModel(
  series: Line[],
  band: { low: Point[]; high: Point[] } | null,
  shades: Shade[],
  guides: Guide[],
  includeZero: boolean,
) {
  const dated = series.flatMap((item) => item.points.map((point) => point[0]));
  if (band) {
    dated.push(...band.low.map((point) => point[0]), ...band.high.map((point) => point[0]));
  }
  if (dated.length === 0) return null;
  dated.sort();
  const t0 = timeOf(dated[0]);
  const t1 = timeOf(dated[dated.length - 1]);
  const values = series.flatMap((item) => item.points.map((point) => point[1]));
  if (band) values.push(...band.low.map((point) => point[1]), ...band.high.map((point) => point[1]));
  const domain = extent(
    values,
    guides.map((guide) => guide.value),
    includeZero,
  );
  const plotW = VIEW_W - PAD.left - PAD.right;
  const plotH = VIEW_H - PAD.top - PAD.bottom;
  const xOf = (time: number) => PAD.left + (t1 === t0 ? 0.5 : (time - t0) / (t1 - t0)) * plotW;
  const yOf = (value: number) => PAD.top + (1 - (value - domain.min) / (domain.max - domain.min)) * plotH;

  const lines = series.map((item) => {
    let path = "";
    let previous: number | null = null;
    const points = item.points.map(([date, value]) => {
      const time = timeOf(date);
      const command = previous != null && time - previous > 1000 * 60 * 60 * 24 * 120 ? "M" : path ? "L" : "M";
      const x = xOf(time);
      const y = yOf(value);
      path += `${command}${x.toFixed(1)} ${y.toFixed(1)}`;
      previous = time;
      return { x, y };
    });
    return { id: item.id, d: path, color: COLOR[item.color], dashed: item.dashed, points };
  });

  let bandPath = "";
  if (band) {
    const high = new Map(band.high);
    const pairs = band.low.flatMap(([date, low]) => {
      const highValue = high.get(date);
      return highValue == null ? [] : [{ date, low, high: highValue }];
    });
    if (pairs.length > 1) {
      const forward = pairs.map((pair) => `${xOf(timeOf(pair.date)).toFixed(1)} ${yOf(pair.high).toFixed(1)}`);
      const back = [...pairs]
        .reverse()
        .map((pair) => `${xOf(timeOf(pair.date)).toFixed(1)} ${yOf(pair.low).toFixed(1)}`);
      bandPath = `M${forward[0]} ${forward
        .slice(1)
        .map((part) => `L${part}`)
        .join(" ")} ${back.map((part) => `L${part}`).join(" ")}Z`;
    }
  }

  const drawnShades = shades.flatMap((shade) => {
    const start = Math.max(timeOf(shade.start), t0);
    const endTime = Math.min(timeOf(shade.end) + 86_400_000, t1);
    if (endTime <= start) return [];
    const x = xOf(start);
    const width = Math.max(1, xOf(endTime) - x);
    return [{ ...shade, x, width }];
  });

  const zeroInside = domain.min < 0 && domain.max > 0;
  return {
    t0,
    t1,
    domain,
    start: dated[0],
    end: dated[dated.length - 1],
    lines,
    band: bandPath,
    shades: drawnShades,
    guides: guides.map((guide) => ({ ...guide, y: yOf(guide.value) })),
    zeroY: zeroInside ? yOf(0) : null,
  };
}

export function BarChart({
  title,
  titleId,
  description,
  source,
  points,
  defaultRange = "5y",
  unit = "",
  shades = [],
}: {
  title: string;
  titleId: string;
  description: string;
  source: string;
  points: Point[];
  defaultRange?: RangeKey;
  unit?: string;
  shades?: Shade[];
}) {
  const [range, setRange] = useState<RangeKey>(defaultRange);
  const [hover, setHover] = useState<Hover | null>(null);
  const end = points.at(-1)?.[0] ?? null;
  const visible = useMemo(() => filterPoints(points, range, end), [points, range, end]);
  const model = useMemo(() => {
    if (visible.length === 0) return null;
    const domain = extent(
      visible.map((point) => point[1]),
      [],
      true,
    );
    const t0 = timeOf(visible[0][0]);
    const t1 = timeOf(visible[visible.length - 1][0]);
    const plotW = VIEW_W - PAD.left - PAD.right;
    const plotH = VIEW_H - PAD.top - PAD.bottom;
    const yOf = (value: number) => PAD.top + (1 - (value - domain.min) / (domain.max - domain.min)) * plotH;
    const slot = plotW / visible.length;
    const zero = yOf(0);
    return {
      domain,
      t0,
      t1,
      start: visible[0][0],
      end: visible[visible.length - 1][0],
      zero,
      bars: visible.map((point, index) => {
        const y = yOf(point[1]);
        const top = Math.min(y, zero);
        return {
          date: point[0],
          value: point[1],
          x: PAD.left + index * slot + slot * 0.15,
          y: top,
          width: Math.max(0.8, slot * 0.7),
          height: Math.max(0.8, Math.abs(y - zero)),
          positive: point[1] >= 0,
        };
      }),
      shades: shades.flatMap((shade) => {
        const start = Math.max(timeOf(shade.start), t0);
        const endTime = Math.min(timeOf(shade.end) + 86_400_000, t1);
        if (endTime <= start || t1 === t0) return [];
        const xOf = (time: number) => PAD.left + ((time - t0) / (t1 - t0)) * plotW;
        const x = xOf(start);
        return [{ ...shade, x, width: Math.max(1, xOf(endTime) - x) }];
      }),
    };
  }, [visible, shades]);

  const last = visible.at(-1);
  const summary = last ? `${title} ${formatAxis(last[1])}${unit} on ${formatDate(last[0])}` : description;

  return (
    <ChartShell
      title={title}
      titleId={titleId}
      description={description}
      source={source}
      range={range}
      onRange={(next) => {
        setRange(next);
        setHover(null);
      }}
      summary={summary}
      table={
        <RangeTable
          caption={`${title}, sampled values`}
          dates={sampleDates(visible)}
          columns={[{ id: "value", label: title, points: visible }]}
          unit={unit}
        />
      }
    >
      {model ? (
        <div className="grid grid-cols-[2.8rem_1fr] gap-1">
          <div className="relative text-[0.7rem] text-muted tabular-nums">
            <span className="absolute top-[2%] right-0">{formatAxis(model.domain.max)}</span>
            <span className="absolute right-0 bottom-[2%]">{formatAxis(model.domain.min)}</span>
          </div>
          <div className="relative min-w-0">
            <svg
              viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
              className="block h-auto w-full"
              role="img"
              aria-label={summary}
              onPointerMove={(event) => {
                if (event.pointerType !== "mouse" || !model) return;
                const svg = event.currentTarget;
                const matrix = svg.getScreenCTM();
                if (!matrix || model.t1 === model.t0) return;
                const point = svg.createSVGPoint();
                point.x = event.clientX;
                point.y = event.clientY;
                const local = point.matrixTransform(matrix.inverse());
                const ratio = (local.x - PAD.left) / (VIEW_W - PAD.left - PAD.right);
                const index = Math.round(ratio * (model.bars.length - 1));
                const bar = model.bars[Math.min(model.bars.length - 1, Math.max(0, index))];
                if (!bar) return;
                setHover({
                  pct: ((timeOf(bar.date) - model.t0) / (model.t1 - model.t0 || 1)) * 100,
                  date: bar.date,
                  rows: [{ label: title, value: `${formatAxis(bar.value)}${unit}`, color: "var(--fg)" }],
                });
              }}
              onPointerLeave={() => setHover(null)}
            >
              {model.shades.map((shade) => (
                <rect
                  key={`${shade.x}`}
                  x={shade.x}
                  y={PAD.top}
                  width={shade.width}
                  height={VIEW_H - PAD.top - PAD.bottom}
                  fill="var(--shade)"
                />
              ))}
              <line
                x1={PAD.left}
                x2={VIEW_W - PAD.right}
                y1={model.zero}
                y2={model.zero}
                stroke="var(--muted)"
              />
              {model.bars.map((bar) => (
                <rect
                  key={bar.date}
                  x={bar.x}
                  y={bar.y}
                  width={bar.width}
                  height={bar.height}
                  fill={bar.positive ? "var(--accent)" : "var(--c4)"}
                />
              ))}
            </svg>
            {hover ? (
              <div
                className="pointer-events-none absolute top-0 z-10 rounded-xl border border-border bg-raised px-2 py-1.5 text-xs"
                style={{ left: `${hover.pct}%`, transform: hover.pct > 65 ? "translateX(-100%)" : undefined }}
              >
                <p className="text-muted">{formatDate(hover.date)}</p>
                <p className="tabular-nums">{hover.rows[0]?.value}</p>
              </div>
            ) : null}
            <div className="mt-1 flex justify-between gap-3 text-xs text-muted">
              <span>{formatMonth(model.start)}</span>
              <span>{formatMonth(model.end)}</span>
            </div>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted">No observations in this range.</p>
      )}
    </ChartShell>
  );
}
