/**
 * Shared cron pipeline
 *
 * One complete tick for a frequency tier:
 *   1. scrape   — fetch pages, upsert new RegulatoryChange rows
 *   2. summarise — run OpenAI on rows that have no diffSummary yet
 *   3. sync      — push summarised rows to the Senso knowledge base
 *
 * Each step is best-effort: errors are logged and collected but don't
 * abort the rest of the pipeline.
 */

import { runScrapersByFrequency, type RunResult } from "~/lib/scrapers/index";
import { summarisePendingChanges } from "~/lib/ai/summarize";
import { syncPendingChangesToSenso } from "~/lib/senso/sync";

export interface PipelineResult {
  frequency: "HIGH" | "DAILY";
  durationMs: number;
  sources: SourceResult[];
}

interface SourceResult {
  slug: string;
  scrape: RunResult;
  summariesGenerated: number;
  sensoSynced: number;
  errors: string[];
}

export async function runPipeline(
  frequency: "HIGH" | "DAILY",
): Promise<PipelineResult> {
  const t0 = Date.now();
  const sourceResults: SourceResult[] = [];

  // ── Step 1: Scrape all sources for this tier ────────────────────────────
  const scrapeResults = await runScrapersByFrequency(frequency);

  // ── Steps 2 + 3: Summarise then sync each source sequentially ──────────
  for (const scrapeResult of scrapeResults) {
    const { sourceSlug } = scrapeResult;
    const errors: string[] = [...scrapeResult.errors];
    let summariesGenerated = 0;
    let sensoSynced = 0;

    // Step 2: AI summarisation (skipped if scrape found nothing new)
    try {
      summariesGenerated = await summarisePendingChanges(sourceSlug);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`Summarise failed: ${msg}`);
      console.error(`[pipeline:${sourceSlug}] summarise error:`, err);
    }

    // Step 3: Senso sync (runs even if summarise count is 0 — might have
    // rows from a prior run that were summarised but not yet synced)
    try {
      sensoSynced = await syncPendingChangesToSenso(sourceSlug);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`Senso sync failed: ${msg}`);
      console.error(`[pipeline:${sourceSlug}] senso sync error:`, err);
    }

    sourceResults.push({
      slug: sourceSlug,
      scrape: scrapeResult,
      summariesGenerated,
      sensoSynced,
      errors,
    });
  }

  return {
    frequency,
    durationMs: Date.now() - t0,
    sources: sourceResults,
  };
}
