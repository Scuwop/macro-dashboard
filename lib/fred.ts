import "server-only";

import { mergeTables, parseFredCsv, type SeriesTable } from "@/lib/csv";
import { unzipTextFiles } from "@/lib/unzip";

const ENDPOINT = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=";

export type FredFetch = {
  table: SeriesTable;
  failures: string[];
};

function isZip(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

async function fetchBatch(ids: readonly string[]): Promise<SeriesTable> {
  const response = await fetch(`${ENDPOINT}${ids.map(encodeURIComponent).join(",")}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
    headers: {
      Accept: "text/csv,application/zip,application/octet-stream,*/*",
      "User-Agent": "julian-menjivar-macro-desk/1.0 (educational; St. Edwards University)",
    },
  });
  if (!response.ok) {
    throw new Error(`${ids.join(",")} HTTP ${response.status}`);
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  if (isZip(bytes)) {
    const files = unzipTextFiles(bytes).filter((file) => file.name.endsWith(".csv"));
    if (files.length === 0) throw new Error(`${ids.join(",")} ZIP had no CSV`);
    return mergeTables(files.map((file) => parseFredCsv(file.text)));
  }

  return parseFredCsv(new TextDecoder().decode(bytes));
}

export async function fetchFred(batches: readonly (readonly string[])[]): Promise<FredFetch> {
  const settled = await Promise.allSettled(batches.map((ids) => fetchBatch(ids)));
  const tables: SeriesTable[] = [];
  const failures: string[] = [];

  settled.forEach((result, index) => {
    if (result.status === "fulfilled") {
      tables.push(result.value);
      return;
    }
    const reason = result.reason instanceof Error ? result.reason.message : "request failed";
    failures.push(`${batches[index].join(",")}: ${reason}`);
  });

  if (tables.length === 0) {
    throw new Error(failures.join("; ") || "FRED returned no data");
  }

  return { table: mergeTables(tables), failures };
}
