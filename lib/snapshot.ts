import "server-only";

import type { SeriesTable } from "@/lib/csv";
import rawSnapshot from "@/data/snapshot.json";

type SnapshotFile = {
  generatedAt: string;
  series: Record<string, [string, number][]>;
};

export function readSnapshot(): { generatedAt: string; series: SeriesTable } {
  const file = rawSnapshot as unknown as SnapshotFile;
  const series: SeriesTable = {};
  for (const [id, points] of Object.entries(file.series ?? {})) {
    series[id] = points.map(([date, value]) => ({ date, value }));
  }
  return { generatedAt: file.generatedAt ?? "", series };
}
