/**
 * SEC scraper
 * Target: https://www.sec.gov/newsroom/press-releases
 *
 * The SEC website blocks generic scrapers but accepts requests from bots that
 * include a descriptive User-Agent with a contact email (fair-access policy).
 * Our nimbleFetch() sets the correct User-Agent automatically.
 *
 * Page structure (Drupal CMS, stable):
 *   .pr-list-page-row                     — one row per press release
 *   .views-field-field-display-title a    — title + href
 *   .views-field-field-publish-date       — published date text
 *   .views-field-field-release-number     — release number (e.g. 2026-87)
 */

import * as cheerio from "cheerio";
import { createHash } from "crypto";
import { nimbleFetch } from "./nimble";
import type { ScrapedArticle, ScrapeResult } from "./types";

const SOURCE_SLUG = "sec";
const SCRAPE_URL = "https://www.sec.gov/newsroom/press-releases";
const BASE_URL = "https://www.sec.gov";

function sha256(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

function normaliseText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

function parseDate(raw: string): Date | null {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  // Handles "May 22, 2026" and ISO dates
  const parsed = new Date(cleaned);
  return isNaN(parsed.getTime()) ? null : parsed;
}

export async function scrapeSec(): Promise<ScrapeResult> {
  const html = await nimbleFetch({ url: SCRAPE_URL });

  const pageHash = sha256(html);
  const $ = cheerio.load(html);
  const articles: ScrapedArticle[] = [];

  $(".pr-list-page-row").each((_, row) => {
    const $row = $(row);

    // Title + URL
    const $titleLink = $row.find(".views-field-field-display-title a").first();
    const title = $titleLink.text().trim();
    if (!title) return;

    let href = $titleLink.attr("href") ?? "";
    if (!href) return;
    if (href.startsWith("/")) href = `${BASE_URL}${href}`;

    // Date
    const dateText = $row
      .find(".views-field-field-publish-date .datetime")
      .text()
      .trim();
    const publishedAt = dateText ? parseDate(dateText) : null;

    // Release number (e.g. "2026-87") — include in content for the hash
    const releaseNum = $row
      .find(".views-field-field-release-number")
      .text()
      .trim();

    // Raw content = title + release number (no full article body on list page)
    const rawContent = normaliseText(
      [releaseNum, title, dateText].filter(Boolean).join(" — "),
    );

    const contentHash = sha256(`${href}::${rawContent}`);

    articles.push({
      title,
      url: href,
      publishedAt,
      rawContent,
      contentHash,
    });
  });

  // Deduplicate by contentHash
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
