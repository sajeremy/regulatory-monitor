import Stripe from "stripe";
import { env } from "~/env";

// Singleton — reused across hot reloads in dev
let _stripe: Stripe | null = null;

export function getStripe(): Stripe {
  _stripe ??= new Stripe(env.STRIPE_SECRET_KEY, {
    apiVersion: "2026-04-22.dahlia",
    typescript: true,
  });
  return _stripe;
}

// Price IDs for the two paid tiers
export const PRICES = {
  PAY_PER_REPORT: env.STRIPE_PRICE_PAY_PER_REPORT,
  MONTHLY: env.STRIPE_PRICE_MONTHLY,
} as const;

// How many credits a single pay-per-report purchase grants
export const CREDITS_PER_PURCHASE = 1;
