import { InflationChart } from "@/components/inflation-chart";
import { Mark } from "@/components/mark";
import { ThemeToggle } from "@/components/theme";
import { BarChart, LineChart } from "@/components/charts";
import { YieldCurve } from "@/components/yield-curve";
import { formatDate, formatMonth, formatNumber, formatPercent, formatSigned, formatTimestamp } from "@/lib/format";
import { LEI_MIN_COMPONENTS, LEI_Z_BURN_IN } from "@/lib/lei";
import type { DashboardModel, FomcView } from "@/lib/model";
import {
  CURVE_CALM,
  CURVE_STRESSED,
  LEI_CALM,
  LEI_SPAN,
  OECD_CHANGE_CALM,
  OECD_CHANGE_STRESSED,
  OECD_LEVEL_CALM,
  OECD_LEVEL_STRESSED,
  RISK_WEIGHTS,
} from "@/lib/risk";
import { SAHM_THRESHOLD } from "@/lib/sahm";

const SOURCE_LABEL = {
  live: "Live FRED",
  mixed: "FRED, snapshot filling gaps",
  snapshot: "Saved snapshot",
} as const;

function meetingLabel(meeting: FomcView): string {
  const start = meeting.start.split("-").map(Number);
  const endDay = Number(meeting.end.slice(8));
  const month = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(
    new Date(Date.UTC(start[0], start[1] - 1, start[2])),
  );
  return `${month} ${start[2]}–${endDay}, ${start[0]}`;
}

function countdown(days: number): string {
  if (days === 0) return "Decision day is today";
  if (days === 1) return "Decision day is tomorrow";
  return `Decision day in ${days} days`;
}

function basisPoints(value: number): string {
  if (value === 0) return "0 bp";
  const sign = value > 0 ? "+" : "−";
  return `${sign}${Math.abs(value)} bp`;
}

function riskColor(score: number): string {
  if (score >= 75) return "var(--c4)";
  if (score >= 50) return "var(--c3)";
  return "var(--accent)";
}

export function Dashboard({ model }: { model: DashboardModel }) {
  const recessionShades = model.recessions.map((span) => ({ ...span, tone: "recession" as const }));
  const spreadShades = [
    ...recessionShades,
    ...model.inversions10y3m.map((span) => ({ ...span, tone: "inversion" as const })),
  ];
  const upcoming = model.schedule.filter((meeting) => !meeting.past);
  const leiCalm = LEI_CALM;
  const leiStressed = LEI_CALM - LEI_SPAN;

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:bg-bg focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4">
        <a className="text-fg" href="https://julian-menjivar.vercel.app" aria-label="Julian Menjivar">
          <Mark />
        </a>
        <nav
          className="order-3 flex w-full flex-wrap gap-x-4 gap-y-1 text-sm sm:order-none sm:w-auto"
          aria-label="Sections"
        >
          <a className="text-muted hover:text-fg" href="#rates">
            Rates
          </a>
          <a className="text-muted hover:text-fg" href="#curve">
            Curve
          </a>
          <a className="text-muted hover:text-fg" href="#inflation">
            Inflation
          </a>
          <a className="text-muted hover:text-fg" href="#labor">
            Labor
          </a>
          <a className="text-muted hover:text-fg" href="#recession">
            Recession
          </a>
        </nav>
        <div className="ml-auto">
          <ThemeToggle />
        </div>
      </header>

      <main id="content" className="mx-auto w-full max-w-6xl flex-1 px-5 pb-16">
        <p className="text-sm font-medium tracking-wide text-accent">finance @ st. edward’s · ai/ml builder</p>
        <h1 className="font-display mt-2 max-w-3xl text-5xl leading-[1.05] font-medium tracking-tight sm:text-6xl">
          Macro desk
        </h1>
        <p className="mt-4 max-w-xl text-lg text-muted">
          Fed funds, the Treasury curve, inflation, and a recession score with the formula on the page.
        </p>

        <div className="mt-8 grid gap-3 md:grid-cols-2">
          <article className="desk-card">
            <p className="text-xs tracking-wide text-accent uppercase">Next FOMC</p>
            {model.nextFomc ? (
              <>
                <p className="font-display mt-2 text-3xl tracking-tight sm:text-4xl">{meetingLabel(model.nextFomc)}</p>
                <p className="mt-2 text-sm text-muted">
                  {countdown(model.nextFomc.days ?? 0)}
                  {model.nextFomc.sep ? " · Summary of Economic Projections" : ""}
                </p>
                {model.nextFomc.note ? <p className="mt-1 text-sm">{model.nextFomc.note}</p> : null}
                <ol className="mt-4 space-y-1 text-sm">
                  {upcoming.slice(0, 4).map((meeting) => (
                    <li key={meeting.end} className="flex flex-wrap justify-between gap-2 border-b border-border py-1">
                      <span className="tabular-nums">{meetingLabel(meeting)}</span>
                      <span className="text-muted">
                        {meeting.sep ? "SEP" : "Policy"}
                        {meeting.note ? " · strategy" : ""}
                      </span>
                    </li>
                  ))}
                </ol>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted">No meeting left on the 2026–2027 calendar.</p>
            )}
          </article>
          <article className="desk-card">
            <p className="text-xs tracking-wide text-accent uppercase">Data</p>
            <p className="font-display mt-2 text-3xl tracking-tight">{SOURCE_LABEL[model.source]}</p>
            <p className="mt-2 text-sm text-muted">
              {model.asOf ? `Markets as of ${formatDate(model.asOf)}.` : "No market print in this snapshot."} Fetched{" "}
              {formatTimestamp(model.fetchedAt)}. The page refreshes on a six-hour cycle.
            </p>
            {model.source !== "live" && model.snapshotGeneratedAt ? (
              <p className="mt-2 text-sm">
                Fallback snapshot saved {formatTimestamp(model.snapshotGeneratedAt)}. The desk still renders if FRED is down.
              </p>
            ) : null}
          </article>
        </div>

        <section className="mt-8" aria-labelledby="week-heading">
          <h2 id="week-heading" className="font-display text-2xl tracking-tight">
            What changed this week
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Market moves versus seven days earlier. Claims are the latest weekly print. Monthly data stays on the cards, dated by its reference period.
          </p>
          <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
            {model.week.map((move) => (
              <li key={move.id} className={`desk-card ${move.emphasis ? "border-accent" : ""}`}>
                <p className="text-xs tracking-wide text-accent uppercase">{move.label}</p>
                <p className="font-display mt-2 text-2xl tabular-nums">{move.delta}</p>
                <p className="mt-1 text-xs text-muted tabular-nums">{move.value}</p>
                <p className="text-xs text-muted">{move.detail}</p>
              </li>
            ))}
          </ul>
        </section>

        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {model.metrics.map((metric) => (
            <li key={metric.id} className="desk-card">
              <p className="text-xs tracking-wide text-accent uppercase">{metric.label}</p>
              <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
                <span className="font-display text-4xl tabular-nums tracking-tight">{metric.value}</span>
                {metric.unit ? <span className="text-sm text-muted">{metric.unit}</span> : null}
              </p>
              {metric.change ? (
                <p className="mt-2 text-sm tabular-nums">
                  {metric.change} <span className="text-muted">{metric.changeHint}</span>
                </p>
              ) : null}
              <p className="mt-1 text-xs text-muted">{metric.asOf}</p>
            </li>
          ))}
        </ul>

        <section id="rates" className="mt-14 scroll-mt-6" aria-labelledby="rates-heading">
          <p className="text-sm font-medium tracking-wide text-accent">Rates</p>
          <h2 id="rates-heading" className="font-display mt-1 text-3xl tracking-tight">
            Policy rate and Treasuries
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            The target range is the setting. The effective rate is what federal funds actually trade at. Treasury yields are constant maturity, from three months to thirty years.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="num-table">
              <caption className="sr-only">Latest Treasury yields and the change over seven days</caption>
              <thead>
                <tr>
                  <th scope="col">Tenor</th>
                  <th scope="col">Yield</th>
                  <th scope="col">Week</th>
                  <th scope="col">Series</th>
                </tr>
              </thead>
              <tbody>
                {model.tenors.map((row) => (
                  <tr key={row.series}>
                    <th scope="row">{row.tenor}</th>
                    <td>{row.value == null ? "—" : `${row.value.toFixed(2)}%`}</td>
                    <td>{row.weekBp == null ? "—" : basisPoints(row.weekBp)}</td>
                    <td className="text-muted">{row.series}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 grid gap-4">
            <LineChart
              title="Federal funds"
              titleId="funds-chart"
              description="Effective rate against the target range. Before December 2008 the target was a single rate."
              source="DFF, DFEDTARU, DFEDTARL, DFEDTAR"
              series={model.funds}
              band={model.fundsBand}
              defaultRange="2y"
              unit="%"
            />
            <LineChart
              title="Treasury yields"
              titleId="yields-chart"
              description="Three-month, two-year, ten-year, and thirty-year yields. The full set of tenors is in the table."
              source="DGS3MO, DGS2, DGS10, DGS30"
              series={model.yields}
              defaultRange="2y"
              unit="%"
            />
          </div>
        </section>

        <section id="curve" className="mt-14 scroll-mt-6" aria-labelledby="curve-heading">
          <p className="text-sm font-medium tracking-wide text-accent">Yield curve</p>
          <h2 id="curve-heading" className="font-display mt-1 text-3xl tracking-tight">
            Today against the last month and the last two years
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Spreads are the ten-year yield minus the shorter yield, in percentage points. A negative spread is an inversion. Rose bands are NBER recessions (USREC). Amber bands are months when the ten-year sat below the three-month.
          </p>
          <div className="mt-4">
            <YieldCurve labels={model.tenorLabels} lines={model.curve} />
          </div>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {model.spreadStats.map((stat) => (
              <li key={stat.id} className="desk-card">
                <p className="text-xs tracking-wide text-accent uppercase">{stat.label}</p>
                <p className="font-display mt-2 text-4xl tabular-nums">
                  {stat.value == null ? "—" : `${formatSigned(stat.value, 2)} pp`}
                </p>
                <p className="mt-2 text-sm">
                  {stat.inverted
                    ? `Inverted for ${stat.businessDays} business days`
                    : "Not inverted"}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {stat.series}
                  {stat.asOf ? ` · ${formatDate(stat.asOf)}` : ""}
                </p>
              </li>
            ))}
          </ul>
          <div className="mt-4">
            <LineChart
              title="Spreads"
              titleId="spreads-chart"
              description="Ten-year minus three-month, and ten-year minus two-year. The zero line is the inversion boundary."
              source="DGS10, DGS3MO, DGS2, USREC"
              series={model.spreads}
              shades={spreadShades}
              includeZero
              defaultRange="10y"
              unit=" pp"
            />
          </div>
        </section>

        <section id="inflation" className="mt-14 scroll-mt-6" aria-labelledby="inflation-heading">
          <p className="text-sm font-medium tracking-wide text-accent">Inflation</p>
          <h2 id="inflation-heading" className="font-display mt-1 text-3xl tracking-tight">
            CPI, PCE, and the 5-year 5-year breakeven
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Core PCE is the series the Committee emphasizes. The 2% line on the chart is the aim, not a forecast. Breakevens are the inflation compensation in TIPS.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="num-table">
              <caption className="sr-only">Latest inflation rates, year-over-year and three-month annualized</caption>
              <thead>
                <tr>
                  <th scope="col">Series</th>
                  <th scope="col">Year-over-year</th>
                  <th scope="col">3-month annualized</th>
                  <th scope="col">Period</th>
                </tr>
              </thead>
              <tbody>
                {model.inflationRows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row">
                      {row.label} <span className="font-normal text-muted">{row.series}</span>
                    </th>
                    <td>{row.yoy == null ? "—" : formatPercent(row.yoy, 1)}</td>
                    <td>{row.ann3m == null ? "—" : formatPercent(row.ann3m, 1)}</td>
                    <td>{row.asOf ? formatMonth(row.asOf) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 grid gap-4">
            <InflationChart yoy={model.inflationYoy} annualized={model.inflationAnn} shades={recessionShades} />
            <LineChart
              title="5-year, 5-year forward breakeven"
              titleId="breakeven-chart"
              description="Market compensation for inflation from five years ahead to ten years ahead."
              source="T5YIFR"
              series={model.breakeven}
              guides={[{ value: 2, label: "2% aim" }]}
              defaultRange="5y"
              unit="%"
            />
          </div>
        </section>

        <section id="labor" className="mt-14 scroll-mt-6" aria-labelledby="labor-heading">
          <p className="text-sm font-medium tracking-wide text-accent">Labor and growth</p>
          <h2 id="labor-heading" className="font-display mt-1 text-3xl tracking-tight">
            Unemployment, payrolls, claims, and real GDP
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Unemployment and payrolls are monthly. Claims are weekly, with a four-week average. Real GDP is quarterly, shown as an annualized percent change.
          </p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {model.laborStats.map((stat) => (
              <li key={stat.id} className="desk-card">
                <p className="text-xs tracking-wide text-accent uppercase">{stat.label}</p>
                <p className="font-display mt-2 text-3xl tabular-nums">{stat.value}</p>
                <p className="mt-2 text-sm text-muted">{stat.hint}</p>
                <p className="mt-1 text-xs text-muted">
                  {stat.series}
                  {stat.asOf ? ` · ${formatMonth(stat.asOf)}` : ""}
                </p>
              </li>
            ))}
          </ul>
          <div className="mt-4 grid gap-4">
            <LineChart
              title="Unemployment rate"
              titleId="unrate-chart"
              description="Civilian unemployment rate, seasonally adjusted."
              source="UNRATE, USREC"
              series={model.unemployment}
              shades={recessionShades}
              defaultRange="10y"
              unit="%"
            />
            <BarChart
              title="Nonfarm payrolls"
              titleId="payrolls-chart"
              description="Monthly change, in thousands of jobs. A negative bar is a decline."
              source="PAYEMS, USREC"
              points={model.payrolls}
              shades={recessionShades}
              defaultRange="5y"
              unit="k"
            />
            <LineChart
              title="Initial claims"
              titleId="claims-chart"
              description="Weekly initial unemployment insurance claims, and the four-week average."
              source="ICSA"
              series={model.claims}
              defaultRange="2y"
            />
            <BarChart
              title="Real GDP"
              titleId="gdp-chart"
              description="Quarterly percent change, annualized, from chain-weighted real GDP."
              source="GDPC1, USREC"
              points={model.gdp}
              shades={recessionShades}
              defaultRange="10y"
              unit="%"
            />
          </div>
        </section>

        <section id="recession" className="mt-14 scroll-mt-6" aria-labelledby="recession-heading">
          <p className="text-sm font-medium tracking-wide text-accent">Recession signals</p>
          <h2 id="recession-heading" className="font-display mt-1 text-3xl tracking-tight">
            Sahm, the curve, a leading proxy, and one score
          </h2>
          <div className="mt-4 grid gap-4 lg:grid-cols-[18rem_1fr]">
            <article className="desk-card">
              <p className="text-xs tracking-wide text-accent uppercase">Recession risk</p>
              <div className="mt-2 flex items-baseline gap-3">
                <p className="font-display text-6xl tabular-nums leading-none">{model.risk.score}</p>
                <p className="text-lg">{model.risk.label}</p>
              </div>
              <div
                className="relative mt-4 h-2 rounded-full bg-border"
                role="img"
                aria-label={`Recession risk ${model.risk.score} out of 100, ${model.risk.label}`}
              >
                <div
                  className="h-full rounded-full"
                  style={{ width: `${model.risk.score}%`, background: riskColor(model.risk.score) }}
                />
              </div>
              <div className="mt-1 flex justify-between text-xs text-muted tabular-nums">
                <span>0</span>
                <span>25</span>
                <span>50</span>
                <span>75</span>
                <span>100</span>
              </div>
              <ul className="mt-4 space-y-3">
                {model.risk.parts.map((part) => (
                  <li key={part.id}>
                    <div className="flex justify-between gap-3 text-sm">
                      <span>
                        {part.label} · {Math.round(part.weight * 100)}%
                      </span>
                      <span className="tabular-nums">{Math.round(part.score)}</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-border">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${part.score}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-muted">{part.detail}</p>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted">{model.risk.note}</p>
            </article>
            <div className="space-y-3 text-sm leading-relaxed">
              <h3 className="font-display text-2xl">How the score is built</h3>
              <p>
                The score runs from 0 to 100. It is a weighted average, not a probability and not a forecast. Sahm is{" "}
                {Math.round(RISK_WEIGHTS.sahm * 100)}%, the yield curve {Math.round(RISK_WEIGHTS.curve * 100)}%, and
                leading indicators {Math.round(RISK_WEIGHTS.leading * 100)}%. If a pillar is missing, the others are
                rescaled so the weights still sum to 100%. Labels: 0–24 Low, 25–49 Moderate, 50–74 Elevated, 75–100 High.
              </p>
              <p>
                <strong className="font-medium">Sahm.</strong> Three-month average of the unemployment rate (UNRATE),
                minus the lowest three-month average over the twelve months ending this month. The window includes the
                current month, so a falling rate reads zero. {formatNumber(0, 2)} maps to 0. The{" "}
                {SAHM_THRESHOLD.toFixed(2)} trigger maps to 100, and anything above it stays at 100.{" "}
                {model.sahm.triggered ? "The rule is triggered." : "The rule is not triggered."}{" "}
                {model.sahm.latest != null && model.sahm.asOf
                  ? `Latest reading ${formatNumber(model.sahm.latest, 2)} as of ${formatMonth(model.sahm.asOf)}.`
                  : ""}
              </p>
              <p>
                <strong className="font-medium">Curve.</strong> Average of the ten-year minus three-month and the
                ten-year minus two-year. A spread of +{CURVE_CALM.toFixed(2)} percentage points maps to 0. A spread of{" "}
                {CURVE_STRESSED.toFixed(2)} maps to 100. A flat curve lands in between: a warning, not a siren.
              </p>
              <p>
                <strong className="font-medium">Leading indicators.</strong> Half the OECD composite leading indicator
                for the United States and half the proxy below. On the OECD index, 100 is trend. A level of{" "}
                {OECD_LEVEL_CALM} maps to 0 and {OECD_LEVEL_STRESSED} maps to 100, blended 60/40 with the six-month
                change (+{OECD_CHANGE_CALM} index points maps to 0, {OECD_CHANGE_STRESSED} maps to 100). The proxy’s
                z-score maps +{leiCalm} to 0 and {leiStressed.toFixed(1)} to 100.
                {model.oecdLatest.value != null
                  ? ` Latest OECD CLI ${formatNumber(model.oecdLatest.value, 2)}${
                      model.oecdLatest.asOf ? ` (${formatMonth(model.oecdLatest.asOf)})` : ""
                    }${
                      model.oecdLatest.change6m != null
                        ? `, six-month change ${formatSigned(model.oecdLatest.change6m, 2)}`
                        : ""
                    }.`
                  : ""}
              </p>
              <p>
                <strong className="font-medium">The proxy is not the Conference Board Leading Economic Index.</strong>{" "}
                That index is not published free on FRED. This one equal-weights seven public series that echo the
                Board’s categories. Hours, claims, permits, orders, equities, and sentiment enter as a six-month change
                (claims are sign-flipped, so fewer claims are stronger). The yield spread enters as its level, not its
                change, because the level is what leads. Each series becomes an expanding-window z-score with a{" "}
                {LEI_Z_BURN_IN}-month burn-in, using only data through that month. A month is included once at least{" "}
                {LEI_MIN_COMPONENTS} components exist. Higher means stronger than that series’ own history. The S&P 500
                series on FRED starts in 2016, so it joins the average only after its burn-in.
              </p>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="num-table">
              <caption className="sr-only">Latest z-score of each leading-proxy component</caption>
              <thead>
                <tr>
                  <th scope="col">Component</th>
                  <th scope="col">Treatment</th>
                  <th scope="col">z</th>
                  <th scope="col">As of</th>
                  <th scope="col">FRED</th>
                </tr>
              </thead>
              <tbody>
                {model.leiRows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row">{row.label}</th>
                    <td className="text-left font-normal whitespace-normal">{row.treatment}</td>
                    <td>{row.z == null ? "—" : formatSigned(row.z, 2)}</td>
                    <td>{row.asOf ? formatMonth(row.asOf) : "—"}</td>
                    <td className="text-muted">{row.series}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 grid gap-4">
            <LineChart
              title="Sahm rule"
              titleId="sahm-chart"
              description="Distance of the three-month unemployment average above its low of the prior twelve months. The gold line is the 0.50 trigger."
              source="UNRATE, USREC"
              series={[
                {
                  id: "SAHM",
                  label: "Sahm indicator",
                  color: "accent",
                  points: model.sahm.points,
                },
              ]}
              guides={[{ value: SAHM_THRESHOLD, label: "0.50 trigger" }]}
              includeZero
              shades={recessionShades}
              defaultRange="10y"
              unit=" pp"
            />
            <LineChart
              title="OECD composite leading indicator"
              titleId="oecd-chart"
              description="Amplitude-adjusted United States CLI. 100 is the long-run trend. This is a published free leading index, not the Conference Board LEI."
              source="USALOLITOAASTSAM, USREC"
              series={[
                {
                  id: "OECD",
                  label: "OECD CLI",
                  color: "accent",
                  points: model.oecd,
                },
              ]}
              guides={[{ value: 100, label: "trend = 100" }]}
              shades={recessionShades}
              defaultRange="10y"
            />
            <LineChart
              title="LEI-style momentum proxy"
              titleId="lei-chart"
              description="Equal-weight average of the component z-scores. Above zero means the mix is stronger than its own history."
              source="AWHMAN, ICSA, PERMIT, ACOGNO, SP500, UMCSENT, DGS10, DGS3MO"
              series={[
                {
                  id: "LEI",
                  label: "Proxy z",
                  color: "c2",
                  points: model.lei,
                },
              ]}
              includeZero
              shades={recessionShades}
              defaultRange="10y"
            />
            <LineChart
              title="Recession risk, history"
              titleId="risk-chart"
              description="The same formula, computed at each month-end. The curve input is the last business day of the month."
              source="UNRATE, DGS10, DGS2, DGS3MO, USALOLITOAASTSAM, USREC"
              series={[
                {
                  id: "RISK",
                  label: "Score",
                  color: "accent",
                  points: model.riskHistory,
                },
              ]}
              shades={recessionShades}
              defaultRange="10y"
            />
          </div>
        </section>

        <details className="mt-10">
          <summary className="text-sm text-muted">Full 2026–2027 FOMC calendar</summary>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Tentative dates from the Board of Governors: the 2026 calendar announced August 9, 2024, and the 2027
            calendar revised November 12, 2026. A meeting stays tentative until the Committee confirms it. The October
            2027 meeting is a strategy session. Policy statements are released on the second day.
          </p>
          <ul className="mt-3 max-w-xl text-sm">
            {model.schedule.map((meeting) => (
              <li key={meeting.end} className="flex flex-wrap justify-between gap-2 border-b border-border py-1.5">
                <span className={meeting.past ? "text-muted" : ""}>{meetingLabel(meeting)}</span>
                <span className="text-muted">
                  {meeting.past ? "Past · " : ""}
                  {meeting.sep ? "SEP" : "No SEP"}
                  {meeting.note ? ` · ${meeting.note}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </details>
        {model.warnings.length > 0 ? (
          <details className="mt-4">
            <summary className="text-sm text-muted">Fetch notes</summary>
            <ul className="mt-2 list-disc pl-5 text-xs text-muted">
              {model.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </details>
        ) : null}
      </main>

      <footer className="mx-auto w-full max-w-6xl px-5 py-6 text-sm text-muted">
        <p className="max-w-3xl text-fg">
          This is a personal educational project by Julian Menjivar, a finance student at St. Edward’s University. It
          is not investment advice, not a solicitation, and not a forecast.
        </p>
        <p className="mt-2 max-w-3xl">
          It is not affiliated with the Federal Reserve, the Conference Board, the OECD, or the Federal Reserve Bank of
          St. Louis. Series on FRED are revised. The recession score is the classroom formula above.
        </p>
        <p className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
          <a className="underline decoration-accent underline-offset-4 hover:text-fg" href="https://fred.stlouisfed.org">
            FRED
          </a>
          <a
            className="underline decoration-accent underline-offset-4 hover:text-fg"
            href="https://julian-menjivar.vercel.app"
          >
            julian-menjivar.vercel.app
          </a>
          <a
            className="underline decoration-accent underline-offset-4 hover:text-fg"
            href="https://github.com/Scuwop"
          >
            GitHub
          </a>
          <span>Revised {model.today.replaceAll("-", "/")}</span>
        </p>
      </footer>
    </div>
  );
}
