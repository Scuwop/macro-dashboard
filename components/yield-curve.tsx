import { formatAxis, formatDate, formatSigned } from "@/lib/format";
import type { CurveLine } from "@/lib/model";

const COLOR = {
  accent: "var(--accent)",
  c2: "var(--c2)",
  c3: "var(--c3)",
  c4: "var(--c4)",
} as const;

const WIDTH = 640;
const HEIGHT = 220;
const PAD_Y = 12;

export function YieldCurve({ labels, lines }: { labels: string[]; lines: CurveLine[] }) {
  const values = lines.flatMap((line) => line.values.filter((value): value is number => value != null));
  if (values.length === 0 || labels.length === 0) {
    return <p className="text-sm text-muted">The curve is unavailable.</p>;
  }
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = high - low || 1;
  const min = low - span * 0.12;
  const max = high + span * 0.12;
  const yOf = (value: number) => PAD_Y + (1 - (value - min) / (max - min)) * (HEIGHT - PAD_Y * 2);
  const xOf = (index: number) => ((index + 0.5) / labels.length) * WIDTH;

  return (
    <div className="desk-card">
      <h3 className="font-display text-2xl tracking-tight">The curve, four dates</h3>
      <p className="mt-1 max-w-xl text-sm text-muted">
        Each point is the last constant-maturity yield on or before that date. Maturities are evenly spaced so the labels stay readable.
      </p>
      <div className="mt-4 grid grid-cols-[2.8rem_1fr] gap-1">
        <div className="relative text-[0.7rem] text-muted tabular-nums">
          <span className="absolute top-[2%] right-0">{formatAxis(max)}%</span>
          <span className="absolute right-0 bottom-[2%]">{formatAxis(min)}%</span>
        </div>
        <div>
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block h-auto w-full" role="img" aria-label="Treasury yield curve today, one month ago, one year ago, and two years ago">
            {[PAD_Y, HEIGHT - PAD_Y].map((y) => (
              <line key={y} x1="0" x2={WIDTH} y1={y} y2={y} stroke="var(--grid)" />
            ))}
            {lines.map((line) => {
              let path = "";
              let open = false;
              line.values.forEach((value, index) => {
                if (value == null) {
                  open = false;
                  return;
                }
                path += `${open ? "L" : "M"}${xOf(index).toFixed(1)} ${yOf(value).toFixed(1)}`;
                open = true;
              });
              return (
                <path
                  key={line.id}
                  d={path}
                  fill="none"
                  stroke={COLOR[line.color]}
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
            {lines[0]?.values.map((value, index) =>
              value == null ? null : (
                <circle key={labels[index]} cx={xOf(index)} cy={yOf(value)} r="2.4" fill={COLOR.accent} />
              ),
            )}
          </svg>
          <div
            className="mt-1 grid text-center text-[0.7rem] text-muted sm:text-xs"
            style={{ gridTemplateColumns: `repeat(${labels.length}, minmax(0, 1fr))` }}
          >
            {labels.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
        </div>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {lines.map((line) => (
          <li key={line.id} className="flex items-center gap-2">
            <span className="inline-block h-0.5 w-4" style={{ background: COLOR[line.color] }} />
            {line.label}
            <span className="text-muted">{formatDate(line.date)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 overflow-x-auto">
        <table className="num-table">
          <caption className="sr-only">Treasury yields by maturity for four dates</caption>
          <thead>
            <tr>
              <th scope="col">Tenor</th>
              {lines.map((line) => (
                <th key={line.id} scope="col">
                  {line.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {labels.map((label, index) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {lines.map((line) => (
                  <td key={line.id}>
                    {line.values[index] == null ? "—" : formatSigned(line.values[index], 2).replace(/^\+/, "")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted">
        FRED: <span className="text-fg">DGS3MO, DGS6MO, DGS1, DGS2, DGS3, DGS5, DGS7, DGS10, DGS20, DGS30</span>
      </p>
    </div>
  );
}
