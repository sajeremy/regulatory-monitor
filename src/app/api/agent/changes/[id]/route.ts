/**
 * GET /api/agent/changes/[id]
 * MPP-gated full report endpoint for AI agents.
 *
 * Protocol flow:
 *   → First request (no Authorization header):
 *     ← 402 Payment Required
 *        WWW-Authenticate: Payment id="..." realm="regulatory-monitor"
 *                          method="stripe" intent="payment"
 *                          request="<base64 {amount,currency,description}>"
 *
 *   → Agent pays: create + confirm a Stripe PaymentIntent for $4.99
 *
 *   → Retry with:
 *        Authorization: Payment scheme="stripe" credential="<paymentIntentId>"
 *     ← 200 Full report JSON
 */

import { NextResponse } from "next/server";
import { db } from "~/server/db";
import { mppGate } from "~/lib/mpp/gate";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  // ── MPP gate — returns 402 or null ──────────────────────────────────────
  const gateResponse = await mppGate(req, `/api/agent/changes/${id}`);
  if (gateResponse) return gateResponse;

  // ── Payment verified — serve full report ────────────────────────────────
  const change = await db.regulatoryChange.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      url: true,
      diffSummary: true,
      impactLevel: true,
      impactRationale: true,
      tags: true,
      publishedAt: true,
      scrapedAt: true,
      rawContent: true,
      source: { select: { slug: true, name: true, baseUrl: true } },
    },
  });

  if (!change) {
    return NextResponse.json({ error: "Change not found" }, { status: 404 });
  }

  return NextResponse.json({
    ...change,
    _meta: {
      accessed_via: "MPP Machine Payment Protocol",
      protocol: "https://mpp.dev/overview",
    },
  });
}
