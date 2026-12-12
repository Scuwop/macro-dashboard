import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import batchesFile from "@/data/batches.json";
import { assemble } from "@/lib/assemble";
import type { SeriesTable } from "@/lib/csv";
import { fetchFred } from "@/lib/fred";
import type { DashboardModel } from "@/lib/model";
import { readSnapshot } from "@/lib/snapshot";

const SERIES_IDS = batchesFile.batches.flat();

/**
 * Six-hour stale-while-revalidate, which is the Cache Components form of ISR.
 * A failed live fetch is not thrown: the last committed snapshot fills the gap
 * so the page still renders. Successful results are what get cached.
 */
export async function getDashboard(): Promise<DashboardModel> {
  "use cache";
  cacheLife({
    stale: 60 * 60,
    revalidate: 60 * 60 * 6,
    expire: 60 * 60 * 24 * 7,
  });
  cacheTag("fred");

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const fetchedAt = new Date().toISOString();
  const snapshot = readSnapshot();
  const warnings: string[] = [];
  let live: SeriesTable = {};

  try {
    const fetched = await fetchFred(batchesFile.batches);
    live = fetched.table;
    warnings.push(...fetched.failures);
  } catch (error) {
    warnings.push(error instanceof Error ? error.message : "FRED request failed");
  }

  const table: SeriesTable = {};
  let liveCount = 0;
  let snapshotCount = 0;
  for (const id of SERIES_IDS) {
    const fromLive = live[id];
    const fromSnapshot = snapshot.series[id];
    if (fromLive && fromLive.length > 0) {
      table[id] = fromLive;
      liveCount += 1;
    } else if (fromSnapshot && fromSnapshot.length > 0) {
      table[id] = fromSnapshot;
      snapshotCount += 1;
    }
  }

  const source = liveCount === 0 ? "snapshot" : snapshotCount > 0 ? "mixed" : "live";

  return assemble({
    table,
    source,
    warnings,
    today,
    fetchedAt,
    snapshotGeneratedAt: snapshot.generatedAt || null,
  });
}
