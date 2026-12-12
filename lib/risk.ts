import { SAHM_THRESHOLD } from "@/lib/sahm";

export const RISK_WEIGHTS = {
  sahm: 0.34,
  curve: 0.33,
  leading: 0.33,
} as const;

/** A spread at or above this (percent) maps to 0 curve risk. */
export const CURVE_CALM = 1.25;
/** A spread at or below this maps to 100 curve risk. */
export const CURVE_STRESSED = -0.75;

/** OECD CLI level (100 = trend). 101 maps to 0, 98 maps to 100. */
export const OECD_LEVEL_CALM = 101;
export const OECD_LEVEL_STRESSED = 98;
/** Six-month change in the CLI, in index points. */
export const OECD_CHANGE_CALM = 0.4;
export const OECD_CHANGE_STRESSED = -0.6;

/**
 * LEI-style z-score. +0.4 maps to 0 risk, −1.5 maps to 100.
 * Zero is a little above the midpoint so an average reading is not "no risk".
 */
export const LEI_CALM = 0.4;
export const LEI_SPAN = 1.9;

export type RiskLabel = "Low" | "Moderate" | "Elevated" | "High";

export type RiskPart = {
  id: "sahm" | "curve" | "leading";
  label: string;
  weight: number;
  score: number;
  detail: string;
};

export type RiskInput = {
  sahm: number | null;
  spread10y2y: number | null;
  spread10y3m: number | null;
  oecdLevel: number | null;
  oecdChange6m: number | null;
  leiZ: number | null;
};

export type RiskResult = {
  score: number;
  label: RiskLabel;
  parts: RiskPart[];
};

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function riskLabel(score: number): RiskLabel {
  if (score >= 75) return "High";
  if (score >= 50) return "Elevated";
  if (score >= 25) return "Moderate";
  return "Low";
}

export function sahmScore(sahm: number): number {
  return clamp((sahm / SAHM_THRESHOLD) * 100, 0, 100);
}

export function curveScore(spread: number): number {
  const span = CURVE_CALM - CURVE_STRESSED;
  return clamp(((CURVE_CALM - spread) / span) * 100, 0, 100);
}

export function oecdScore(level: number, change6m: number | null): number {
  const levelSpan = OECD_LEVEL_CALM - OECD_LEVEL_STRESSED;
  const levelScore = clamp(((OECD_LEVEL_CALM - level) / levelSpan) * 100, 0, 100);
  if (change6m == null) return levelScore;
  const changeSpan = OECD_CHANGE_CALM - OECD_CHANGE_STRESSED;
  const changeScore = clamp(((OECD_CHANGE_CALM - change6m) / changeSpan) * 100, 0, 100);
  return 0.6 * levelScore + 0.4 * changeScore;
}

export function leiScore(z: number): number {
  return clamp(((LEI_CALM - z) / LEI_SPAN) * 100, 0, 100);
}

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/**
 * Transparent 0–100 composite. Missing pillars are dropped and the remaining
 * weights are scaled so they still sum to 1. This is not a probability.
 */
export function recessionRisk(input: RiskInput): RiskResult {
  const drafts: { id: RiskPart["id"]; label: string; base: number; score: number; detail: string }[] =
    [];

  if (input.sahm != null && Number.isFinite(input.sahm)) {
    const score = sahmScore(input.sahm);
    drafts.push({
      id: "sahm",
      label: "Sahm rule",
      base: RISK_WEIGHTS.sahm,
      score,
      detail:
        input.sahm >= SAHM_THRESHOLD
          ? `${input.sahm.toFixed(2)} pp, at or above the ${SAHM_THRESHOLD.toFixed(2)} trigger`
          : `${input.sahm.toFixed(2)} pp versus a ${SAHM_THRESHOLD.toFixed(2)} trigger`,
    });
  }

  const curves: { name: string; value: number; score: number }[] = [];
  if (input.spread10y3m != null && Number.isFinite(input.spread10y3m)) {
    curves.push({
      name: "10Y–3M",
      value: input.spread10y3m,
      score: curveScore(input.spread10y3m),
    });
  }
  if (input.spread10y2y != null && Number.isFinite(input.spread10y2y)) {
    curves.push({
      name: "10Y–2Y",
      value: input.spread10y2y,
      score: curveScore(input.spread10y2y),
    });
  }
  if (curves.length > 0) {
    drafts.push({
      id: "curve",
      label: "Yield curve",
      base: RISK_WEIGHTS.curve,
      score: average(curves.map((item) => item.score)),
      detail: curves
        .map((item) => `${item.name} ${item.value >= 0 ? "+" : ""}${item.value.toFixed(2)} pp`)
        .join(", "),
    });
  }

  const leading: string[] = [];
  const leadingScores: number[] = [];
  if (input.oecdLevel != null && Number.isFinite(input.oecdLevel)) {
    leadingScores.push(oecdScore(input.oecdLevel, input.oecdChange6m));
    const change =
      input.oecdChange6m == null
        ? "6-month change unavailable"
        : `6-month change ${input.oecdChange6m >= 0 ? "+" : ""}${input.oecdChange6m.toFixed(2)}`;
    leading.push(`OECD CLI ${input.oecdLevel.toFixed(2)} (${change})`);
  }
  if (input.leiZ != null && Number.isFinite(input.leiZ)) {
    leadingScores.push(leiScore(input.leiZ));
    leading.push(`LEI-style proxy z ${input.leiZ >= 0 ? "+" : ""}${input.leiZ.toFixed(2)}`);
  }
  if (leadingScores.length > 0) {
    drafts.push({
      id: "leading",
      label: "Leading indicators",
      base: RISK_WEIGHTS.leading,
      score: average(leadingScores),
      detail: leading.join("; "),
    });
  }

  const weightTotal = drafts.reduce((sum, part) => sum + part.base, 0);
  const parts: RiskPart[] = drafts.map((part) => ({
    id: part.id,
    label: part.label,
    weight: weightTotal === 0 ? 0 : part.base / weightTotal,
    score: part.score,
    detail: part.detail,
  }));

  const score =
    parts.length === 0
      ? 0
      : Math.round(parts.reduce((sum, part) => sum + part.weight * part.score, 0));

  return { score, label: riskLabel(score), parts };
}
