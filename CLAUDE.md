# Regulatory Change Monitor — CLAUDE.md

Hackathon project. Agent that scrapes federal/state financial regulators,
diffs new content against a Senso knowledge base, generates plain-English
impact summaries via Claude, and gates full reports behind MPP payments.

---

## Stack

| Layer | Tech |
|---|---|
| Framework | Next.js 15 (App Router) + T3 scaffold |
| API | tRPC v11 |
| ORM | Prisma 6 → Supabase (PostgreSQL) |
| Scraping | Nimble API |
| Knowledge base | Senso |
| AI summaries | Anthropic Claude (claude-sonnet-4-6) |
| Payments | MPP (pay-per-report + subscription) |
| Package manager | pnpm |

---

## Database — Supabase

- Project ref: `afwrfawfudsehkocelkx`
- Region: `us-east-1`
- `DATABASE_URL` → pooler host, port 5432 (session mode)
- `DIRECT_URL` → direct host `db.afwrfawfudsehkocelkx.supabase.co:5432`
- Schema lives in `prisma/schema.prisma`

## Prisma Models

### WatchedSource
Represents one regulatory body we scrape.
- `slug` — unique key used everywhere (cfpb, sec, fdic, nydfs, ca-dfpi)
- `frequency` — enum: HIGH (6h) | DAILY (24h)
- `lastContentHash` — SHA-256 of last body; skip scrape if unchanged

### RegulatoryChange
One detected document (press release, rule, guidance).
- `@@unique([sourceId, contentHash])` — idempotent ingestion
- `diffSummary` — Claude plain-English output
- `impactLevel` — LOW | MEDIUM | HIGH | CRITICAL
- `tags` — String[] Postgres array (e.g. ["mortgage", "TILA"])
- `sensoDocId` — set after upsert into Senso KB

### Subscription
User access tier gated by MPP.
- `plan` — FREE | PAY_PER_REPORT | MONTHLY
- `reportCredits` — decremented on each report download
- `watchedSourceSlugs` — String[] of source slugs user tracks

---

## Regulatory Sources

| Slug | Name | URL | Frequency |
|---|---|---|---|
| cfpb | Consumer Financial Protection Bureau | https://www.consumerfinance.gov/activity/newsroom/ | HIGH (6h) |
| sec | Securities & Exchange Commission | https://www.sec.gov/news/pressreleases | HIGH (6h) |
| fdic | Federal Deposit Insurance Corporation | https://www.fdic.gov/news/press-releases/ | DAILY |
| nydfs | NY Dept of Financial Services | https://www.dfs.ny.gov/reports_and_publications/press_releases | DAILY |
| ca-dfpi | CA Dept of Financial Protection & Innovation | https://dfpi.ca.gov/newsroom/ | DAILY |

---

## Key File Locations

```
src/
  lib/
    scrapers/
      cfpb.ts          # Nimble scraper for CFPB (Component 2)
      index.ts         # Generic scraper runner
    ai/
      summarize.ts     # Claude impact summary (Component 4)
    senso/
      sync.ts          # Senso KB upsert (Component 5)
    mpp/
      client.ts        # MPP payment client (Component 7)
  server/
    api/
      routers/
        changes.ts     # tRPC: list/get regulatory changes (Component 6)
        sources.ts     # tRPC: list/manage watched sources
        subscriptions.ts # tRPC: subscription + credit management
  app/
    api/
      cron/
        scrape-high/route.ts   # 6h cron for HIGH sources (Component 8)
        scrape-daily/route.ts  # 24h cron for DAILY sources
      webhooks/
        mpp/route.ts   # MPP payment webhook (Component 7)
prisma/
  schema.prisma        # ✅ Done
  seed.ts              # Component 3 — seeds 5 WatchedSource rows
```

---

## Build Order (Components)

- [x] **C1** — T3 scaffold + Prisma schema (WatchedSource, RegulatoryChange, Subscription)
- [ ] **C2** — Nimble CFPB scraper (`src/lib/scrapers/cfpb.ts`)
- [ ] **C3** — Seed all 5 WatchedSource rows (`prisma/seed.ts`)
- [ ] **C4** — Claude summarizer (`src/lib/ai/summarize.ts`)
- [ ] **C5** — Senso KB sync (`src/lib/senso/sync.ts`)
- [ ] **C6** — tRPC routers (changes, sources, subscriptions)
- [ ] **C7** — MPP payment endpoints + webhook
- [ ] **C8** — Next.js cron route handlers (tiered schedule)
- [ ] **C9** — Dashboard UI (feed, change detail, paywall)

---

## Scraper Architecture

1. Cron fires → fetch `WatchedSource` rows by frequency
2. Nimble fetches the page → SHA-256 hash of body
3. Compare hash to `lastContentHash` → skip if unchanged
4. Parse HTML → extract `{title, url, publishedAt, rawContent}`
5. `@@unique([sourceId, contentHash])` upsert → skip duplicates
6. Queue Claude summarization → fill `diffSummary + impactLevel`
7. Upsert into Senso KB → store `sensoDocId`

## Paywall Logic

- **FREE** — sees headline + impactLevel only
- **PAY_PER_REPORT** — burns 1 credit → full report unlocked
- **MONTHLY** — unlimited access
- MPP webhook updates `plan`, `status`, `reportCredits`

---

## Commands

```bash
pnpm dev              # start dev server
pnpm db:push          # push schema to Supabase (no migration file)
pnpm db:generate      # create migration file + apply
pnpm db:studio        # open Prisma Studio
pnpm typecheck        # tsc --noEmit
```
