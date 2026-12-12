import type { Observation, SeriesTable } from "@/lib/csv";
import { addMonths } from "@/lib/dates";
import { FOMC_MEETINGS, nextMeeting } from "@/lib/fomc";
import {
  formatBp,
  formatClaims,
  formatDate,
  formatJobs,
  formatSpan,
  formatPercent,
  formatSignedPp,
} from "@/lib/format";
import { leiProxy } from "@/lib/lei";
import type { DashboardModel, Line, SeriesColor, WeekMove } from "@/lib/model";
import { recessionRisk } from "@/lib/risk";
import { isSahmTriggered, sahmRule } from "@/lib/sahm";
import { inversionSpans, spread, trailingInversion } from "@/lib/spreads";
import {
  annualizedFromLag,
  changeOverDays,
  differenceFromLag,
  flagSpans,
  lastObservation,
  mapByMonth,
  monthAverage,
  monthLast,
  percentFromLag,
  priorDifferentValue,
  priorObservation,
  thinSeries,
  trailingAverage,
  valueOnOrBefore,
} from "@/lib/transform";

const TENORS = [
  { id: "DGS3MO", label: "3M" },
  { id: "DGS6MO", label: "6M" },
  { id: "DGS1", label: "1Y" },
  { id: "DGS2", label: "2Y" },
  { id: "DGS3", label: "3Y" },
  { id: "DGS5", label: "5Y" },
  { id: "DGS7", label: "7Y" },
  { id: "DGS10", label: "10Y" },
  { id: "DGS20", label: "20Y" },
  { id: "DGS30", label: "30Y" },
] as const;

type AssembleInput = {
  table: SeriesTable;
  source: DashboardModel["source"];
  warnings: string[];
  today: string;
  fetchedAt: string;
  snapshotGeneratedAt: string | null;
};

function take(table: SeriesTable, id: string): Observation[] {
  return table[id] ?? [];
}

function asLine(
  id: string,
  label: string,
  color: SeriesColor,
  series: readonly Observation[],
  digits = 2,
  dashed = false,
): Line {
  return { id, label, color, points: thinSeries(series, digits), dashed: dashed || undefined };
}

function thinPairs(
  pairs: readonly { date: string; lo: number; hi: number }[],
): { low: [string, number][]; high: [string, number][] } | null {
  if (pairs.length === 0) return null;
  const tail = 1000;
  let kept = pairs;
  if (pairs.length > tail + 400) {
    const head = pairs.slice(0, -tail);
    const recent = pairs.slice(-tail);
    const monthly: typeof pairs[number][] = [];
    let month = "";
    let last: (typeof pairs)[number] | null = null;
    for (const pair of head) {
      const key = pair.date.slice(0, 7);
      if (month && key !== month && last) monthly.push(last);
      month = key;
      last = pair;
    }
    if (last && last.date.slice(0, 7) !== recent[0].date.slice(0, 7)) monthly.push(last);
    kept = [...monthly, ...recent];
  }
  return {
    low: kept.map((pair) => [pair.date, pair.lo]),
    high: kept.map((pair) => [pair.date, pair.hi]),
  };
}

function rateMove(
  id: string,
  label: string,
  series: readonly Observation[],
  digits = 2,
): WeekMove | null {
  const change = changeOverDays(series, 7);
  if (!change) return null;
  return {
    id,
    label,
    delta: formatBp(change.delta),
    value: formatPercent(change.latest.value, digits),
    detail: formatSpan(change.prior.date, change.latest.date),
    emphasis: Math.abs(change.delta) >= 0.1,
  };
}

export function assemble(input: AssembleInput): DashboardModel {
  const { table, today } = input;
  const dgs10 = take(table, "DGS10");
  const dgs2 = take(table, "DGS2");
  const dgs3m = take(table, "DGS3MO");
  const dff = take(table, "DFF");
  const upper = take(table, "DFEDTARU");
  const lower = take(table, "DFEDTARL");
  const target = take(table, "DFEDTAR");
  const unrate = take(table, "UNRATE");
  const payems = take(table, "PAYEMS");
  const claims = take(table, "ICSA");
  const gdpLevel = take(table, "GDPC1");
  const cpi = take(table, "CPIAUCSL");
  const coreCpi = take(table, "CPILFESL");
  const pce = take(table, "PCEPI");
  const corePce = take(table, "PCEPILFE");
  const breakeven = take(table, "T5YIFR");
  const oecd = take(table, "USALOLITOAASTSAM");

  const spread2s = spread(dgs10, dgs2);
  const spread3m = spread(dgs10, dgs3m);
  const sahmValues = sahmRule(unrate.map((point) => point.value));
  const sahmSeries: Observation[] = [];
  for (let index = 0; index < unrate.length; index += 1) {
    const value = sahmValues[index];
    if (value != null) sahmSeries.push({ date: unrate[index].date, value });
  }

  const cpiYoy = percentFromLag(cpi, 12);
  const coreCpiYoy = percentFromLag(coreCpi, 12);
  const pceYoy = percentFromLag(pce, 12);
  const corePceYoy = percentFromLag(corePce, 12);
  const cpiAnn = annualizedFromLag(cpi, 3, 4);
  const coreCpiAnn = annualizedFromLag(coreCpi, 3, 4);
  const pceAnn = annualizedFromLag(pce, 3, 4);
  const corePceAnn = annualizedFromLag(corePce, 3, 4);
  const payrollChange = differenceFromLag(payems, 1);
  const gdpGrowth = annualizedFromLag(gdpLevel, 3, 4);
  const claimsAverage = trailingAverage(claims, 4);
  const oecdChange = differenceFromLag(oecd, 6);

  const lei = leiProxy({
    hours: take(table, "AWHMAN"),
    claims: monthAverage(claims),
    permits: take(table, "PERMIT"),
    orders: take(table, "ACOGNO"),
    equities: monthAverage(take(table, "SP500")),
    sentiment: take(table, "UMCSENT"),
    spread: monthAverage(spread3m),
  });

  const sahmMonth = mapByMonth(sahmSeries);
  const spread2Month = mapByMonth(monthLast(spread2s));
  const spread3Month = mapByMonth(monthLast(spread3m));
  const oecdMonth = mapByMonth(oecd);
  const oecdChangeMonth = mapByMonth(oecdChange);
  const leiMonth = mapByMonth(lei.history);
  const riskMonths = new Set<string>([
    ...sahmMonth.keys(),
    ...spread2Month.keys(),
    ...spread3Month.keys(),
  ]);
  const riskHistory: Observation[] = [];
  for (const month of [...riskMonths].sort()) {
    const result = recessionRisk({
      sahm: sahmMonth.get(month) ?? null,
      spread10y2y: spread2Month.get(month) ?? null,
      spread10y3m: spread3Month.get(month) ?? null,
      oecdLevel: oecdMonth.get(month) ?? null,
      oecdChange6m: oecdChangeMonth.get(month) ?? null,
      leiZ: leiMonth.get(month) ?? null,
    });
    if (result.parts.length === 0) continue;
    riskHistory.push({ date: `${month}-01`, value: result.score });
  }

  const latestSahm = lastObservation(sahmSeries);
  const latest2s = lastObservation(spread2s);
  const latest3m = lastObservation(spread3m);
  const latestOecd = lastObservation(oecd);
  const latestOecdChange = lastObservation(oecdChange);
  const latestLei = lastObservation(lei.history);
  const risk = recessionRisk({
    sahm: latestSahm?.value ?? null,
    spread10y2y: latest2s?.value ?? null,
    spread10y3m: latest3m?.value ?? null,
    oecdLevel: latestOecd?.value ?? null,
    oecdChange6m: latestOecdChange?.value ?? null,
    leiZ: latestLei?.value ?? null,
  });

  const marketDates = [lastObservation(dgs10)?.date, lastObservation(dff)?.date].filter(
    (date): date is string => Boolean(date),
  );
  const asOf = marketDates.sort().at(-1) ?? null;
  const anchor = lastObservation(dgs10)?.date ?? asOf ?? today;

  const curveDates = [
    { id: "now", label: "Latest", target: anchor, color: "accent" as const },
    { id: "m1", label: "1 month ago", target: addMonths(anchor, -1), color: "c2" as const },
    { id: "y1", label: "1 year ago", target: addMonths(anchor, -12), color: "c3" as const },
    { id: "y2", label: "2 years ago", target: addMonths(anchor, -24), color: "c4" as const },
  ];
  const curve = curveDates.map((vintage) => {
    const resolved = valueOnOrBefore(dgs10, vintage.target);
    return {
      id: vintage.id,
      label: vintage.label,
      date: resolved?.date ?? vintage.target,
      color: vintage.color,
      values: TENORS.map((tenor) => valueOnOrBefore(take(table, tenor.id), vintage.target)?.value ?? null),
    };
  });

  const lowerByDate = new Map(lower.map((point) => [point.date, point.value]));
  const bandPairs = upper.flatMap((point) => {
    const low = lowerByDate.get(point.date);
    if (low == null) return [];
    return [{ date: point.date, lo: low, hi: point.value }];
  });

  const latestUpper = lastObservation(upper);
  const latestLower = lastObservation(lower);
  const latestFunds = lastObservation(dff);
  const fundsStep = priorDifferentValue(upper);
  const fundsDay = priorObservation(dff);
  const twoYear = lastObservation(dgs2);
  const tenYear = lastObservation(dgs10);
  const twoYearDay = priorObservation(dgs2);
  const tenYearDay = priorObservation(dgs10);
  const spread2Day = priorObservation(spread2s);
  const spread3Day = priorObservation(spread3m);
  const unrateDay = priorObservation(unrate);
  const corePceLatest = lastObservation(corePceYoy);
  const corePcePrior = priorObservation(corePceYoy);

  const metrics: DashboardModel["metrics"] = [];
  if (latestLower && latestUpper) {
    metrics.push({
      id: "target",
      label: "Fed funds target",
      value: `${latestLower.value.toFixed(2)}–${latestUpper.value.toFixed(2)}`,
      unit: "%",
      change: fundsStep ? formatBp(fundsStep.delta) : null,
      changeHint: fundsStep ? `vs the prior setting on ${formatDate(fundsStep.prior.date)}` : "range",
      asOf: formatDate(latestUpper.date),
    });
  }
  if (latestFunds) {
    metrics.push({
      id: "dff",
      label: "Effective funds",
      value: latestFunds.value.toFixed(2),
      unit: "%",
      change: fundsDay ? formatBp(fundsDay.delta) : null,
      changeHint: "vs prior day",
      asOf: formatDate(latestFunds.date),
    });
  }
  if (twoYear) {
    metrics.push({
      id: "dgs2",
      label: "2-year Treasury",
      value: twoYear.value.toFixed(2),
      unit: "%",
      change: twoYearDay ? formatBp(twoYearDay.delta) : null,
      changeHint: "vs prior close",
      asOf: formatDate(twoYear.date),
    });
  }
  if (tenYear) {
    metrics.push({
      id: "dgs10",
      label: "10-year Treasury",
      value: tenYear.value.toFixed(2),
      unit: "%",
      change: tenYearDay ? formatBp(tenYearDay.delta) : null,
      changeHint: "vs prior close",
      asOf: formatDate(tenYear.date),
    });
  }
  if (latest2s) {
    metrics.push({
      id: "s2",
      label: "10-year minus 2-year",
      value: formatSignedPp(latest2s.value, 2),
      unit: "",
      change: spread2Day ? formatBp(spread2Day.delta) : null,
      changeHint: "vs prior close",
      asOf: formatDate(latest2s.date),
    });
  }
  if (latest3m) {
    metrics.push({
      id: "s3",
      label: "10-year minus 3-month",
      value: formatSignedPp(latest3m.value, 2),
      unit: "",
      change: spread3Day ? formatBp(spread3Day.delta) : null,
      changeHint: "vs prior close",
      asOf: formatDate(latest3m.date),
    });
  }
  if (corePceLatest) {
    metrics.push({
      id: "pce",
      label: "Core PCE",
      value: corePceLatest.value.toFixed(1),
      unit: "% YoY",
      change: corePcePrior ? formatSignedPp(corePcePrior.delta, 1) : null,
      changeHint: "vs prior month",
      asOf: formatDate(corePceLatest.date),
    });
  }
  if (lastObservation(unrate)) {
    const latest = lastObservation(unrate)!;
    metrics.push({
      id: "unrate",
      label: "Unemployment",
      value: latest.value.toFixed(1),
      unit: "%",
      change: unrateDay ? formatSignedPp(unrateDay.delta, 1) : null,
      changeHint: "vs prior month",
      asOf: formatDate(latest.date),
    });
  }

  const week = [
    rateMove("target", "Target ceiling", upper),
    rateMove("dff", "Effective funds", dff),
    rateMove("3m", "3-month", dgs3m),
    rateMove("2y", "2-year", dgs2),
    rateMove("10y", "10-year", dgs10),
    rateMove("30y", "30-year", take(table, "DGS30")),
    rateMove("s2", "10Y–2Y", spread2s),
    rateMove("s3", "10Y–3M", spread3m),
    rateMove("be", "5y5y breakeven", breakeven),
  ].filter((move): move is WeekMove => move != null);

  const claimsChange = priorObservation(claims);
  const claimsLatest = lastObservation(claims);
  if (claimsChange && claimsLatest && claimsLatest.date >= addMonths(today, -1)) {
    week.push({
      id: "claims",
      label: "Initial claims",
      delta: `${claimsChange.delta > 0 ? "+" : claimsChange.delta < 0 ? "−" : ""}${Math.abs(Math.round(claimsChange.delta)).toLocaleString("en-US")}`,
      value: formatClaims(claimsLatest.value),
      detail: formatSpan(claimsChange.prior.date, claimsLatest.date),
      emphasis: Math.abs(claimsChange.delta) >= 10_000,
    });
  }

  const upcoming = nextMeeting(today);
  const schedule = FOMC_MEETINGS.map((meeting) => ({
    ...meeting,
    past: meeting.end < today,
    days: meeting.end < today ? null : meeting.end === upcoming?.end ? upcoming.days : null,
  }));

  const inv3m = trailingInversion(spread3m);
  const inv2s = trailingInversion(spread2s);
  const payrollLatest = lastObservation(payrollChange);
  const gdpLatest = lastObservation(gdpGrowth);
  const claimsMaLatest = lastObservation(claimsAverage);

  const inflationSpecs = [
    { id: "cpi", label: "CPI", series: "CPIAUCSL", yoy: cpiYoy, ann: cpiAnn, color: "accent" as const },
    { id: "corecpi", label: "Core CPI", series: "CPILFESL", yoy: coreCpiYoy, ann: coreCpiAnn, color: "c2" as const },
    { id: "pce", label: "PCE", series: "PCEPI", yoy: pceYoy, ann: pceAnn, color: "c3" as const },
    { id: "corepce", label: "Core PCE", series: "PCEPILFE", yoy: corePceYoy, ann: corePceAnn, color: "c4" as const },
  ];

  const noteParts = [
    latest3m ? `curve ${formatDate(latest3m.date)}` : null,
    latestSahm ? `Sahm ${formatDate(latestSahm.date)}` : null,
    latestLei ? `proxy ${formatDate(latestLei.date)}` : null,
    latestOecd ? `OECD CLI ${formatDate(latestOecd.date)}` : null,
  ].filter((part): part is string => Boolean(part));

  return {
    source: input.source,
    fetchedAt: input.fetchedAt,
    today,
    asOf,
    snapshotGeneratedAt: input.snapshotGeneratedAt,
    warnings: input.warnings,
    nextFomc: upcoming
      ? { ...upcoming, past: false, days: upcoming.days }
      : null,
    schedule,
    week,
    metrics,
    tenorLabels: TENORS.map((tenor) => tenor.label),
    tenors: TENORS.map((tenor) => {
      const series = take(table, tenor.id);
      const latest = lastObservation(series);
      const weekChange = changeOverDays(series, 7);
      return {
        tenor: tenor.label,
        series: tenor.id,
        value: latest?.value ?? null,
        weekBp: weekChange ? Math.round(weekChange.delta * 100) : null,
      };
    }),
    funds: [
      asLine("DFF", "Effective", "accent", dff),
      asLine("DFEDTAR", "Target, before the range", "c3", target, 2, true),
    ],
    fundsBand: thinPairs(bandPairs),
    yields: [
      asLine("DGS3MO", "3-month", "accent", dgs3m),
      asLine("DGS2", "2-year", "c2", dgs2),
      asLine("DGS10", "10-year", "c3", dgs10),
      asLine("DGS30", "30-year", "c4", take(table, "DGS30")),
    ],
    curve,
    spreads: [
      asLine("10Y3M", "10-year minus 3-month", "accent", spread3m),
      asLine("10Y2Y", "10-year minus 2-year", "c3", spread2s),
    ],
    spreadStats: [
      {
        id: "10Y3M",
        label: "10-year minus 3-month",
        series: "DGS10 − DGS3MO",
        value: latest3m?.value ?? null,
        asOf: latest3m?.date ?? null,
        inverted: inv3m.inverted,
        businessDays: inv3m.observations,
      },
      {
        id: "10Y2Y",
        label: "10-year minus 2-year",
        series: "DGS10 − DGS2",
        value: latest2s?.value ?? null,
        asOf: latest2s?.date ?? null,
        inverted: inv2s.inverted,
        businessDays: inv2s.observations,
      },
    ],
    recessions: flagSpans(take(table, "USREC"), 1),
    inversions10y3m: inversionSpans(spread3m),
    inflationRows: inflationSpecs.map((spec) => ({
      id: spec.id,
      label: spec.label,
      series: spec.series,
      asOf: lastObservation(spec.yoy)?.date ?? null,
      yoy: lastObservation(spec.yoy)?.value ?? null,
      ann3m: lastObservation(spec.ann)?.value ?? null,
    })),
    inflationYoy: inflationSpecs.map((spec) => asLine(spec.series, spec.label, spec.color, spec.yoy, 2)),
    inflationAnn: inflationSpecs.map((spec) => asLine(spec.series, spec.label, spec.color, spec.ann, 2)),
    breakeven: [asLine("T5YIFR", "5-year, 5-year forward", "accent", breakeven)],
    unemployment: [asLine("UNRATE", "Unemployment", "accent", unrate, 1)],
    payrolls: thinSeries(payrollChange, 1),
    claims: [
      asLine("ICSA", "Initial claims", "accent", claims, 0),
      asLine("ICSA4", "4-week average", "c2", claimsAverage, 0),
    ],
    gdp: thinSeries(gdpGrowth, 2),
    laborStats: [
      {
        id: "unrate",
        label: "Unemployment",
        value: lastObservation(unrate) ? `${lastObservation(unrate)!.value.toFixed(1)}%` : "—",
        hint: unrateDay ? `${formatSignedPp(unrateDay.delta, 1)} vs prior month` : "",
        asOf: lastObservation(unrate)?.date ?? null,
        series: "UNRATE",
      },
      {
        id: "payems",
        label: "Payrolls",
        value: payrollLatest ? formatJobs(payrollLatest.value) : "—",
        hint: "monthly change",
        asOf: payrollLatest?.date ?? null,
        series: "PAYEMS",
      },
      {
        id: "icsa",
        label: "Initial claims",
        value: claimsLatest ? formatClaims(claimsLatest.value) : "—",
        hint: claimsMaLatest ? `4-week average ${formatClaims(claimsMaLatest.value)}` : "weekly",
        asOf: claimsLatest?.date ?? null,
        series: "ICSA",
      },
      {
        id: "gdp",
        label: "Real GDP",
        value: gdpLatest ? formatPercent(gdpLatest.value, 1) : "—",
        hint: "quarterly, annualized",
        asOf: gdpLatest?.date ?? null,
        series: "GDPC1",
      },
    ],
    sahm: {
      latest: latestSahm?.value ?? null,
      triggered: latestSahm != null && isSahmTriggered(latestSahm.value),
      asOf: latestSahm?.date ?? null,
      points: thinSeries(sahmSeries, 2),
    },
    leiRows: lei.rows,
    lei: thinSeries(lei.history, 2),
    oecd: thinSeries(oecd, 2),
    oecdLatest: {
      value: latestOecd?.value ?? null,
      asOf: latestOecd?.date ?? null,
      change6m: latestOecdChange?.value ?? null,
    },
    risk: {
      score: risk.score,
      label: risk.label,
      parts: risk.parts,
      note: noteParts.join(" · "),
    },
    riskHistory: thinSeries(riskHistory, 0),
  };
}
