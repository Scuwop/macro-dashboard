import { connection } from "next/server";
import { getDashboard } from "@/lib/load";

export async function GET() {
  await connection();
  const dashboard = await getDashboard();
  return Response.json({
    ok: true,
    source: dashboard.source,
    asOf: dashboard.asOf,
    fetchedAt: dashboard.fetchedAt,
    snapshotGeneratedAt: dashboard.snapshotGeneratedAt,
    nextFomc: dashboard.nextFomc?.end ?? null,
    risk: dashboard.risk.score,
  });
}
