/**
 * Scraper orchestrator
 *
 * runScraper() is the single entry point called by cron routes.
 * It:
 *   1. Loads the WatchedSource from DB
 *   2. Runs the source-specific scrape function
 *   3. Early-exits if the page hash hasn't changed
 *   4. Upserts new RegulatoryChange rows (idempotent via @@unique)
 *   5. Updates lastScrapedAt + lastContentHash on the source
 */

import { db } from "~/server/db";
import { scrapeCfpb } from "./cfpb";
import { scrapeSec } from "./sec";
import type { ScrapeResult } from "./types";

type ScraperFn = () => Promise<ScrapeResult>;

/** Registry — add new scrapers here as we build them */
const SCRAPERS: Record<string, ScraperFn> = {
  cfpb: scrapeCfpb,
  sec: scrapeSec,
  // fdic:  scrapeFdic,   — TODO
  // nydfs: scrapeNydfs,  — TODO
  // "ca-dfpi": scrapeCaDfpi, — TODO
};

export interface RunResult {
  sourceSlug: string;
  skipped: boolean; // true if page hash unchanged
  newItems: number;
  errors: string[];
}

/**
 * Run the scraper for a single source slug.
 * Safe to call concurrently for multiple slugs.
 */
export async function runScraper(slug: string): Promise<RunResult> {
  const errors: string[] = [];

  const source = await db.watchedSource.findUnique({ where: { slug } });
  if (!source) {
    return { sourceSlug: slug, skipped: true, newItems: 0, errors: [`Unknown source: ${slug}`] };
  }
  if (!source.isActive) {
    return { sourceSlug: slug, skipped: true, newItems: 0, errors: [] };
  }

  const scraperFn = SCRAPERS[slug];
  if (!scraperFn) {
    return { sourceSlug: slug, skipped: true, newItems: 0, errors: [`No scraper registered for: ${slug}`] };
  }

  let result: ScrapeResult;
  try {
    result = await scraperFn();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    errors.push(`Scrape failed: ${msg}`);
    return { sourceSlug: slug, skipped: false, newItems: 0, errors };
  }

  // Early-exit: page body hasn't changed since last scrape
  if (source.lastContentHash && source.lastContentHash === result.pageHash) {
    await db.watchedSource.update({
      where: { id: source.id },
      data: { lastScrapedAt: result.scrapedAt },
    });
    return { sourceSlug: slug, skipped: true, newItems: 0, errors: [] };
  }

  // Upsert each article — @@unique([sourceId, contentHash]) handles dedup
  let newItems = 0;
  for (const article of result.articles) {
    try {
      const created = await db.regulatoryChange.upsert({
        where: {
          sourceId_contentHash: {
            sourceId: source.id,
            contentHash: article.contentHash,
          },
        },
        create: {
          sourceId: source.id,
          title: article.title,
          url: article.url,
          contentHash: article.contentHash,
          rawContent: article.rawContent,
          publishedAt: article.publishedAt,
          scrapedAt: result.scrapedAt,
          impactLevel: "MEDIUM", // Claude will refine this in Component 4
          tags: [],
        },
        update: {
          // Update mutable fields if the doc was re-scraped with new content
          rawContent: article.rawContent,
          scrapedAt: result.scrapedAt,
        },
      });
      // upsert returns the record; check if it was newly created
      if (created.createdAt.getTime() === created.updatedAt.getTime()) {
        newItems++;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`Upsert failed for "${article.title}": ${msg}`);
    }
  }

  // Update source metadata
  await db.watchedSource.update({
    where: { id: source.id },
    data: {
      lastScrapedAt: result.scrapedAt,
      lastContentHash: result.pageHash,
    },
  });

  return { sourceSlug: slug, skipped: false, newItems, errors };
}

/**
 * Run all active scrapers for a given frequency tier.
 * Called by the HIGH (6h) and DAILY cron routes.
 */
export async function runScrapersByFrequency(
  frequency: "HIGH" | "DAILY",
): Promise<RunResult[]> {
  const sources = await db.watchedSource.findMany({
    where: { frequency, isActive: true },
    select: { slug: true },
  });

  return Promise.all(sources.map((s) => runScraper(s.slug)));
}
