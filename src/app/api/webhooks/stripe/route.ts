/**
 * POST /api/webhooks/stripe
 * Receives and verifies Stripe webhook events.
 *
 * Handles:
 *   checkout.session.completed  → grant credits or activate monthly plan
 *   invoice.paid                → renew monthly subscription
 *   invoice.payment_failed      → mark subscription PAST_DUE
 *   customer.subscription.deleted → mark subscription CANCELLED
 *
 * Stripe CLI for local testing:
 *   stripe listen --forward-to localhost:3000/api/webhooks/stripe
 */

import { NextResponse } from "next/server";
import { SubscriptionStatus } from "@db/index";
import { getStripe } from "~/lib/stripe/client";
import { db } from "~/server/db";
import { env } from "~/env";

// Must read raw body for signature verification — do NOT use req.json()
export async function POST(req: Request) {
  const rawBody = await req.text();
  const sig = req.headers.get("stripe-signature") ?? "";
  const stripe = getStripe();

  // ── 1. Verify signature ────────────────────────────────────────────────
  let event;
  try {
    event = stripe.webhooks.constructEvent(
      rawBody,
      sig,
      env.STRIPE_WEBHOOK_SECRET,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Bad signature";
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  // ── 2. Handle events ───────────────────────────────────────────────────
  try {
    switch (event.type) {
      // One-time purchase completed OR subscription started
      case "checkout.session.completed": {
        const session = event.data.object;
        const userEmail = session.metadata?.userEmail ?? session.customer_email;
        const plan = session.metadata?.plan as "PAY_PER_REPORT" | "MONTHLY" | undefined;

        if (!userEmail || !plan) break;

        if (plan === "PAY_PER_REPORT") {
          const credits = Number(session.metadata?.credits ?? 1);
          await upsertSubscription(userEmail, "PAY_PER_REPORT", {
            reportCreditsIncrement: credits,
            mppSubscriptionId: session.id,
          });
        } else if (plan === "MONTHLY") {
          const stripeSubId =
            typeof session.subscription === "string"
              ? session.subscription
              : session.subscription?.id;
          await upsertSubscription(userEmail, "MONTHLY", {
            mppSubscriptionId: stripeSubId,
            status: "ACTIVE",
          });
        }
        break;
      }

      // Monthly renewal
      case "invoice.paid": {
        const invoice = event.data.object;
        // Stripe v22: subscription ID lives at invoice.parent.subscription_details.subscription
        const subRef = invoice.parent?.subscription_details?.subscription;
        const subId = typeof subRef === "string" ? subRef : subRef?.id;
        if (!subId) break;

        await db.subscription.updateMany({
          where: { mppSubscriptionId: subId },
          data: { status: SubscriptionStatus.ACTIVE, expiresAt: null },
        });
        break;
      }

      // Payment failed — flag for retry
      case "invoice.payment_failed": {
        const invoice = event.data.object;
        const subRef = invoice.parent?.subscription_details?.subscription;
        const subId = typeof subRef === "string" ? subRef : subRef?.id;
        if (!subId) break;

        await db.subscription.updateMany({
          where: { mppSubscriptionId: subId },
          data: { status: SubscriptionStatus.PAST_DUE },
        });
        break;
      }

      // Cancellation
      case "customer.subscription.deleted": {
        const sub = event.data.object;
        await db.subscription.updateMany({
          where: { mppSubscriptionId: sub.id },
          data: { status: SubscriptionStatus.CANCELLED },
        });
        break;
      }

      default:
        break;
    }
  } catch (err) {
    console.error("Webhook handler error:", err);
    return NextResponse.json({ error: "Handler failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}

// ── Helper ─────────────────────────────────────────────────────────────────

async function upsertSubscription(
  userEmail: string,
  plan: "PAY_PER_REPORT" | "MONTHLY",
  opts: {
    reportCreditsIncrement?: number;
    mppSubscriptionId?: string;
    status?: SubscriptionStatus;
  } = {},
) {
  const existing = await db.subscription.findFirst({
    where: {
      userEmail,
      status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.PAST_DUE] },
    },
    orderBy: { createdAt: "desc" },
  });

  if (existing) {
    await db.subscription.update({
      where: { id: existing.id },
      data: {
        plan,
        status: opts.status ?? SubscriptionStatus.ACTIVE,
        ...(opts.reportCreditsIncrement && {
          reportCredits: { increment: opts.reportCreditsIncrement },
        }),
        ...(opts.mppSubscriptionId && {
          mppSubscriptionId: opts.mppSubscriptionId,
        }),
      },
    });
  } else {
    await db.subscription.create({
      data: {
        userEmail,
        plan,
        status: opts.status ?? SubscriptionStatus.ACTIVE,
        reportCredits: opts.reportCreditsIncrement ?? 0,
        watchedSourceSlugs: [],
        mppSubscriptionId: opts.mppSubscriptionId,
      },
    });
  }
}
