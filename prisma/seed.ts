/**
 * Seed: WatchedSource rows for all 5 regulatory bodies
 *
 * Run with: pnpm db:seed
 * (add "db:seed": "tsx prisma/seed.ts" to package.json scripts)
 *
 * Safe to re-run — uses upsert on the unique `slug` field.
 */

import { PrismaClient } from "../generated/prisma";

const db = new PrismaClient();

const SOURCES = [
  // ── HIGH frequency (every 6 hours) ─────────────────────────────────────
  {
    slug: "cfpb",
    name: "Consumer Financial Protection Bureau",
    baseUrl: "https://www.consumerfinance.gov",
    scrapeUrl: "https://www.consumerfinance.gov/activity/newsroom/",
    frequency: "HIGH" as const,
  },
  {
    slug: "sec",
    name: "Securities & Exchange Commission",
    baseUrl: "https://www.sec.gov",
    scrapeUrl: "https://www.sec.gov/news/pressreleases",
    frequency: "HIGH" as const,
  },

  // ── DAILY frequency (every 24 hours) ───────────────────────────────────
  {
    slug: "fdic",
    name: "Federal Deposit Insurance Corporation",
    baseUrl: "https://www.fdic.gov",
    scrapeUrl: "https://www.fdic.gov/news/press-releases/",
    frequency: "DAILY" as const,
  },
  {
    slug: "nydfs",
    name: "NY Dept of Financial Services",
    baseUrl: "https://www.dfs.ny.gov",
    scrapeUrl: "https://www.dfs.ny.gov/reports_and_publications/press_releases",
    frequency: "DAILY" as const,
  },
  {
    slug: "ca-dfpi",
    name: "CA Dept of Financial Protection & Innovation",
    baseUrl: "https://dfpi.ca.gov",
    scrapeUrl: "https://dfpi.ca.gov/newsroom/",
    frequency: "DAILY" as const,
  },
] as const;

async function main() {
  console.log("🌱  Seeding WatchedSource rows…");

  for (const source of SOURCES) {
    const record = await db.watchedSource.upsert({
      where: { slug: source.slug },
      create: { ...source, isActive: true },
      update: {
        name: source.name,
        baseUrl: source.baseUrl,
        scrapeUrl: source.scrapeUrl,
        frequency: source.frequency,
      },
    });
    console.log(`  ✓ ${record.slug} (${record.frequency})`);
  }

  console.log("\n✅  Done — 5 sources seeded.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
