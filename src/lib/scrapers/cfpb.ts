/**
 * CFPB scraper
 * Target: https://www.consumerfinance.gov/activity/newsroom/
 *
 * The CFPB newsroom lists press releases, blog posts, and enforcement actions.
 * We extract each article's title, URL, date, and text content, then hash it
 * so downstream code can skip unchanged documents.
 */

import * as cheerio from "cheerio";
import { createHash } from "crypto";
import { nimbleFetch } from "./nimble";
import type { ScrapedArticle, ScrapeResult } from "./types";

const SOURCE_SLUG = "cfpb";
// URL moved from /activity/newsroom/ to /about-us/newsroom/ (May 2026)
const SCRAPE_URL = "https://www.consumerfinance.gov/about-us/newsroom/";
const BASE_URL = "https://www.consumerfinance.gov";

/** SHA-256 a string and return hex digest */
function sha256(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

/** Normalise whitespace and strip boilerplate for a stable hash */
function normaliseText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

/** Parse a US-formatted date string like "May 23, 2026" → Date | null */
function parseDate(raw: string): Date | null {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  const parsed = new Date(cleaned);
  return isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Scrape the CFPB newsroom page and return structured articles.
 * Call this from the cron route — it does NOT write to the DB itself.
 */
export async function scrapeCfpb(): Promise<ScrapeResult> {
  const html = await nimbleFetch({ url: SCRAPE_URL, country: "US" });

  const pageHash = sha256(html);
  const $ = cheerio.load(html);
  const articles: ScrapedArticle[] = [];

  // CFPB newsroom markup — each item is inside an <article> or list item
  // with class patterns like "o-post-preview" or "m-list__item"
  // We target the widest selector and filter by content quality.
  const selectors = [
    "article.o-post-preview",       // primary newsroom cards
    ".o-filterable-list-controls + * li", // filtered list items
    ".o-post-preview",              // fallback
  ];

  const articleSelector = selectors.join(", ");

  $(articleSelector).each((_, el) => {
    const $el = $(el);

    // Title + link
    const $link = $el.find("a").first();
    const title = $link.text().trim() || $el.find("h2,h3,h4").first().text().trim();
    if (!title) return; // skip empty

    let href = $link.attr("href") ?? "";
    if (!href) return;
    // Make absolute
    if (href.startsWith("/")) href = `${BASE_URL}${href}`;

    // Date
    const dateText =
      $el.find("time").attr("datetime") ??
      $el.find("time").text() ??
      $el.find(".o-post-preview__description time").text() ??
      "";
    const publishedAt = dateText ? parseDate(dateText) : null;

    // Body text — take the full visible text of the card as a summary proxy
    // Full article text is fetched lazily only when Claude needs to summarise
    const rawContent = normaliseText($el.text());
    if (rawContent.length < 20) return; // skip nav ghosts

    const contentHash = sha256(`${href}::${rawContent}`);

    articles.push({
      title,
      url: href,
      publishedAt,
      rawContent,
      contentHash,
    });
  });

  // Deduplicate by contentHash (same article can appear in multiple selectors)
  const seen = new Set<string>();
  const unique = articles.filter((a) => {
    if (seen.has(a.contentHash)) return false;
    seen.add(a.contentHash);
    return true;
  });

  return {
    sourceSlug: SOURCE_SLUG,
    articles: unique,
    pageHash,
    scrapedAt: new Date(),
  };
}
