/**
 * POST /api/checkout
 * Creates a Stripe Checkout Session for human users.
 *
 * Body: { userEmail: string, plan: "PAY_PER_REPORT" | "MONTHLY" }
 * Returns: { url: string } — redirect the browser to this URL
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { getStripe, PRICES, CREDITS_PER_PURCHASE } from "~/lib/stripe/client";
import { env } from "~/env";

const BodySchema = z.object({
  userEmail: z.string().email(),
  plan: z.enum(["PAY_PER_REPORT", "MONTHLY"]),
});

export async function POST(req: Request) {
  try {
    const body = BodySchema.parse(await req.json());
    const stripe = getStripe();

    const isSubscription = body.plan === "MONTHLY";
    const priceId = PRICES[body.plan];

    const session = await stripe.checkout.sessions.create({
      mode: isSubscription ? "subscription" : "payment",
      customer_email: body.userEmail,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${env.NEXT_PUBLIC_APP_URL}/account?payment=success`,
      cancel_url: `${env.NEXT_PUBLIC_APP_URL}/account?payment=cancelled`,
      metadata: {
        userEmail: body.userEmail,
        plan: body.plan,
        // Credits granted on successful one-time purchase
        ...(body.plan === "PAY_PER_REPORT" && {
          credits: String(CREDITS_PER_PURCHASE),
        }),
      },
    });

    return NextResponse.json({ url: session.url });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
