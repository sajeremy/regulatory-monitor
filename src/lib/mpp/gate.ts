/**
 * MPP (Machine Payment Protocol) HTTP 402 gate
 *
 * Flow for AI agents:
 *   1. Agent → GET /api/agent/changes/[id]
 *   2. Server  ← 402 + WWW-Authenticate: Payment challenge header
 *   3. Agent pays via Stripe (creates + confirms a PaymentIntent)
 *   4. Agent → GET /api/agent/changes/[id]
 *              + Authorization: Payment scheme="stripe" credential="<paymentIntentId>"
 *   5. Server verifies PaymentIntent status with Stripe → serves report
 *
 * Uses mppx for challenge/credential serialisation (RFC-draft compliant).
 */

import { Challenge, Credential } from "mppx";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { getStripe } from "~/lib/stripe/client";
import { env } from "~/env";

// Price in cents for a single agent report access
export const AGENT_REPORT_PRICE_CENTS = 499; // $4.99

// ── Build + return a 402 response ─────────────────────────────────────────

export function paymentRequired(resourcePath: string): Response {
  const challenge = Challenge.from({
    id: randomUUID(),
    intent: "payment",
    method: "stripe",
    realm: env.MPP_REALM,
    request: {
      amount: AGENT_REPORT_PRICE_CENTS,
      currency: "usd",
      description: `Regulatory report: ${resourcePath}`,
    },
  });

  const wwwAuth = Challenge.serialize(challenge);

  return new Response(
    JSON.stringify({
      error: "payment_required",
      message:
        "This report requires payment. Follow the MPP protocol: pay via Stripe and retry with Authorization header.",
      amount_cents: AGENT_REPORT_PRICE_CENTS,
      currency: "usd",
      mpp_protocol: "https://mpp.dev/overview",
    }),
    {
      status: 402,
      headers: {
        "Content-Type": "application/json",
        "WWW-Authenticate": wwwAuth,
      },
    },
  );
}

// ── Verify an incoming credential ─────────────────────────────────────────

export interface VerifyResult {
  ok: boolean;
  paymentIntentId?: string;
  error?: string;
}

/**
 * Extract and verify the MPP payment credential from a request.
 * Expects: Authorization: Payment scheme="stripe" credential="<paymentIntentId>"
 */
export async function verifyMppCredential(
  req: Request,
): Promise<VerifyResult> {
  // 1. Extract credential from Authorization header
  let credential;
  try {
    credential = Credential.fromRequest(req);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Missing Authorization header",
    };
  }

  // 2. Serialize back to string to extract the PaymentIntent ID
  // The agent sets the credential value to the Stripe PaymentIntent ID
  const serialized = Credential.serialize(credential);
  // Header format: Payment scheme="stripe" credential="pi_..."
  const paymentIntentId = serialized.match(/credential="([^"]+)"/)?.[1] ?? "";

  if (!paymentIntentId?.startsWith("pi_")) {
    return { ok: false, error: "Invalid credential: expected Stripe PaymentIntent ID" };
  }

  // 3. Verify with Stripe that payment succeeded
  try {
    const stripe = getStripe();
    const intent = await stripe.paymentIntents.retrieve(paymentIntentId);

    if (intent.status !== "succeeded") {
      return {
        ok: false,
        error: `PaymentIntent status is "${intent.status}" — expected "succeeded"`,
      };
    }

    return { ok: true, paymentIntentId };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Stripe verification failed",
    };
  }
}

// ── Convenience wrapper used in route handlers ─────────────────────────────

/**
 * Run the full MPP gate check.
 * Returns null if payment is verified, or a Response to return immediately.
 */
export async function mppGate(
  req: Request,
  resourcePath: string,
): Promise<Response | null> {
  const authHeader = req.headers.get("authorization");

  // No auth header → issue 402 challenge
  if (!authHeader) {
    return paymentRequired(resourcePath);
  }

  const result = await verifyMppCredential(req);
  if (!result.ok) {
    return NextResponse.json(
      { error: "payment_verification_failed", detail: result.error },
      { status: 402 },
    );
  }

  return null; // verified — let the route handler proceed
}
