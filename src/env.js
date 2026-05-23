import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  server: {
    // Database (Supabase / PostgreSQL)
    DATABASE_URL: z.string().url(),
    DIRECT_URL: z.string().url(),

    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),

    // Nimble web-scraping API
    NIMBLE_API_KEY: z.string().min(1),

    // Senso knowledge-base
    SENSO_API_KEY: z.string().min(1),
    SENSO_ORG_ID: z.string().min(1),

    // OpenAI
    OPENAI_API_KEY: z.string().min(1),

    // Stripe — human checkout + webhooks
    STRIPE_SECRET_KEY: z.string().min(1),
    STRIPE_WEBHOOK_SECRET: z.string().min(1),
    STRIPE_PRICE_PAY_PER_REPORT: z.string().min(1), // price_...
    STRIPE_PRICE_MONTHLY: z.string().min(1),         // price_...

    // MPP — agent-facing HTTP 402 gate
    MPP_REALM: z.string().default("regulatory-monitor"),

    // Cron — shared secret to prevent unauthorized triggers
    CRON_SECRET: z.string().min(1),

    // SEC fair-access User-Agent contact email
    CONTACT_EMAIL: z.string().email(),
  },

  client: {
    // Exposed to browser for Stripe.js redirect
    NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  },

  runtimeEnv: {
    DATABASE_URL: process.env.DATABASE_URL,
    DIRECT_URL: process.env.DIRECT_URL,
    NODE_ENV: process.env.NODE_ENV,
    NIMBLE_API_KEY: process.env.NIMBLE_API_KEY,
    SENSO_API_KEY: process.env.SENSO_API_KEY,
    SENSO_ORG_ID: process.env.SENSO_ORG_ID,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
    STRIPE_PRICE_PAY_PER_REPORT: process.env.STRIPE_PRICE_PAY_PER_REPORT,
    STRIPE_PRICE_MONTHLY: process.env.STRIPE_PRICE_MONTHLY,
    MPP_REALM: process.env.MPP_REALM,
    CRON_SECRET: process.env.CRON_SECRET,
    CONTACT_EMAIL: process.env.CONTACT_EMAIL,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  },

  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  emptyStringAsUndefined: true,
});
