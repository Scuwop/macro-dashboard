"use client";

import { useState } from "react";
import { LineChart, type Shade } from "@/components/charts";
import type { Line } from "@/lib/model";

export function InflationChart({
  yoy,
  annualized,
  shades,
}: {
  yoy: Line[];
  annualized: Line[];
  shades: Shade[];
}) {
  const [mode, setMode] = useState<"yoy" | "ann">("yoy");
  return (
    <LineChart
      title="Inflation"
      titleId="inflation-chart-title"
      description={
        mode === "yoy"
          ? "Percent change from twelve months earlier."
          : "Three-month change, compounded to a year. It turns faster and is noisier."
      }
      source="CPIAUCSL, CPILFESL, PCEPI, PCEPILFE"
      series={mode === "yoy" ? yoy : annualized}
      shades={shades}
      guides={[{ value: 2, label: "2% aim" }]}
      defaultRange="5y"
      unit="%"
      controls={
        <div role="radiogroup" aria-label="Inflation transform" className="flex flex-wrap gap-1">
          {(
            [
              ["yoy", "Year-over-year"],
              ["ann", "3-month annualized"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={mode === key}
              onClick={() => setMode(key)}
              className={`min-h-11 rounded-full border px-3 text-sm ${
                mode === key ? "border-accent text-fg" : "border-transparent text-muted hover:border-border"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      }
    />
  );
}
