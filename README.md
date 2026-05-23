# Regulatory Change Monitor

An AI-powered agent that continuously watches federal and state financial regulators, detects new guidance and press releases, and delivers plain-English impact summaries — gated behind a pay-per-report paywall.

Built as a hackathon project.

---

## What It Does

1. **Scrapes** five major financial regulatory bodies on a scheduled cadence (every 6 hours or daily).
2. **Detects changes** by SHA-256 hashing page content — only new or updated documents are processed.
3. **Summarizes** each regulatory change using Claude, producing a plain-English impact assessment with a severity level (`LOW` / `MEDIUM` / `HIGH` / `CRITICAL`) and topic tags (e.g. `mortgage`, `TILA`).
4. **Syncs** summaries into a Senso knowledge base for retrieval and search.
5. **Gates** full reports behind MPP payments — free users see the headline and impact level only; paying users unlock the full analysis.

---

## Monitored Sources

| Regulator | Slug | Schedule |
|---|---|---|
| Consumer Financial Protection Bureau | `cfpb` | Every 6 hours |
| Securities & Exchange Commission | `sec` | Every 6 hours |
| Federal Deposit Insurance Corporation | `fdic` | Daily |
| NY Dept of Financial Services | `nydfs` | Daily |
| CA Dept of Financial Protection & Innovation | `ca-dfpi` | Daily |

---

## Features

- **Idempotent ingestion** — `@@unique([sourceId, contentHash])` prevents duplicate records even if a cron fires twice.
- **Tiered access** — FREE (headline only), PAY_PER_REPORT (burns 1 credit), MONTHLY (unlimited).
- **Webhook-driven payments** — MPP webhook updates user plan and credit balance in real time.
- **AI summaries** — Claude (`claude-sonnet-4-6`) generates structured impact summaries with impact level and topic tags.
- **Knowledge base sync** — each change is upserted into Senso and the returned `sensoDocId` is stored for linking.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | [Next.js 15](https://nextjs.org) (App Router) |
| API | [tRPC v11](https://trpc.io) |
| ORM | [Prisma 6](https://prisma.io) → Supabase (PostgreSQL) |
| Database | [Supabase](https://supabase.com) |
| Scraping | Direct fetch with SEC-compliant User-Agent |
| AI summaries | [Anthropic Claude](https://anthropic.com) (`claude-sonnet-4-6`) |
| Knowledge base | [Senso](https://senso.ai) |
| Payments | MPP (pay-per-report + subscription) |
| Styling | [Tailwind CSS](https://tailwindcss.com) |
| Package manager | pnpm |

---

## Project Structure

```
src/
  lib/
    scrapers/
      cfpb.ts          # CFPB HTML parser
      sec.ts           # SEC HTML parser
      index.ts         # Generic scraper runner
      nimble.ts        # HTTP fetch wrapper (SEC-compliant User-Agent)
    ai/
      summarize.ts     # Claude impact summary generation
    senso/
      sync.ts          # Senso KB upsert
    mpp/
      gate.ts          # Paywall access logic
  server/
    api/
      routers/
        changes.ts     # tRPC: list/get regulatory changes
        sources.ts     # tRPC: list/manage watched sources
        subscriptions.ts # tRPC: subscription + credit management
  app/
    api/
      cron/
        scrape-high/   # 6-hour cron for HIGH-frequency sources
        scrape-daily/  # 24-hour cron for DAILY sources
      webhooks/
        mpp/           # MPP payment webhook handler
prisma/
  schema.prisma        # DB schema (WatchedSource, RegulatoryChange, Subscription)
  seed.ts              # Seeds 5 WatchedSource rows
```

---

## Getting Started

### Prerequisites

- Node.js 20+
- pnpm
- A Supabase project
- Anthropic API key
- Senso API credentials
- MPP account + webhook secret

### Environment Variables

Copy `.env.example` to `.env` and fill in:

```bash
# Database
DATABASE_URL=          # Supabase pooler connection string (port 5432, session mode)
DIRECT_URL=            # Direct connection (db.<ref>.supabase.co:5432)

# Anthropic
ANTHROPIC_API_KEY=

# Senso
SENSO_API_KEY=
SENSO_ORG_ID=

# MPP
MPP_SECRET_KEY=
MPP_WEBHOOK_SECRET=
```

### Setup

```bash
pnpm install           # install dependencies
pnpm db:push           # push Prisma schema to Supabase
pnpm db:seed           # seed the 5 WatchedSource rows
pnpm dev               # start the dev server at http://localhost:3000
```

### Other Commands

```bash
pnpm db:generate       # create a Prisma migration file + apply
pnpm db:studio         # open Prisma Studio (visual DB browser)
pnpm typecheck         # run TypeScript compiler check
```

---

## Paywall Logic

| Plan | Access |
|---|---|
| `FREE` | Headline + impact level |
| `PAY_PER_REPORT` | Full report (burns 1 credit per download) |
| `MONTHLY` | Unlimited full reports |

MPP webhooks automatically update a user's `plan`, `status`, and `reportCredits` fields when a payment is processed.

---

## Deployment

Deploy to [Vercel](https://vercel.com) — the cron routes in `src/app/api/cron/` map to [Vercel Cron Jobs](https://vercel.com/docs/cron-jobs) via `vercel.json`.
