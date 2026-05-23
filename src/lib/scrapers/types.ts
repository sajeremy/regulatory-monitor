// Shared types for all scrapers

export interface ScrapedArticle {
  title: string;
  url: string;
  publishedAt: Date | null;
  rawContent: string; // full text extracted from the page
  contentHash: string; // SHA-256 of rawContent
}

export interface ScrapeResult {
  sourceSlug: string;
  articles: ScrapedArticle[];
  pageHash: string; // SHA-256 of the full page body — used for early-exit
  scrapedAt: Date;
}
