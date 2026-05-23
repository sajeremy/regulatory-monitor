/**
 * GET /api/agent/changes
 * Agent-facing endpoint — returns headline feed (no paywall).
 *
 * Query params:
 *   source    — filter by slug (cfpb, sec, fdic, nydfs, ca-dfpi)
 *   impact    — filter by level (LOW, MEDIUM, HIGH, CRITICAL)
 *   limit     — max results (default 20, max 100)
 *   cursor    — pagination cursor (last change ID)
 *
 * Full reports are at GET /api/agent/changes/[id] (MPP 402 gated).
 */

import { NextResponse } from "next/server";
import { type ImpactLevel } from "@db/index";
import { db } from "~/server/db";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);

  const source = searchParams.get("source") ?? undefined;
  const impact = searchParams.get("impact") ?? undefined;
  const limit = Math.min(Number(searchParams.get("limit") ?? 20), 100);
  const cursor = searchParams.get("cursor") ?? undefined;

  const items = await db.regulatoryChange.findMany({
    where: {
      ...(source && { source: { slug: source } }),
      ...(impact && { impactLevel: impact as ImpactLevel }),
      ...(cursor && { id: { lt: cursor } }),
    },
    orderBy: { scrapedAt: "desc" },
    take: limit + 1,
    select: {
      id: true,
      title: true,
      url: true,
      impactLevel: true,
      tags: true,
      publishedAt: true,
      scrapedAt: true,
      source: { select: { slug: true, name: true } },
    },
  });

  const hasMore = items.length > limit;
  if (hasMore) items.pop();

  return NextResponse.json({
    items,
    nextCursor: hasMore ? items.at(-1)?.id : null,
    _links: {
      self: "/api/agent/changes",
      report: "/api/agent/changes/{id}  (MPP 402 gated — $4.99/report)",
      protocol: "https://mpp.dev/overview",
    },
  });
}
