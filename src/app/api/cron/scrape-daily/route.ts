/**
 * GET /api/cron/scrape-daily
 * Runs the full scrape → summarise → Senso-sync pipeline for DAILY-frequency
 * sources (FDIC, NYDFS, CA-DFPI). Fires once per day via Vercel Cron.
 *
 * Security: protected by CRON_SECRET — Vercel injects the
 * Authorization header automatically; manually pass it for local testing:
 *   curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/scrape-daily
 *
 * Returns JSON with per-source stats so you can tail Vercel logs.
 */

import { NextResponse } from "next/server";
import { env } from "~/env";
import { runPipeline } from "~/lib/cron/pipeline";

// Tell Next.js this route has no cacheable response
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  // ── Auth check ────────────────────────────────────────────────────────
  const auth = req.headers.get("authorization") ?? "";
  if (auth !== `Bearer ${env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // ── Run pipeline ──────────────────────────────────────────────────────
  console.log("[cron/scrape-daily] starting DAILY pipeline");
  const result = await runPipeline("DAILY");
  console.log("[cron/scrape-daily] finished in", result.durationMs, "ms");

  return NextResponse.json(result);
}
