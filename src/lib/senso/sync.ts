/**
 * Component 5 — Senso knowledge-base sync
 *
 * Responsibilities:
 *  1. Build a rich document payload from a RegulatoryChange row
 *  2. Upsert it into Senso (create first time, replace on re-scrape)
 *  3. Write the returned sensoDocId + sensoSyncedAt back to the DB row
 *  4. Expose a batch helper for the cron pipeline
 *
 * Senso acts as the semantic search layer — once changes are in here,
 * the AI summary step can also pull *related past changes* as context,
 * and the dashboard can offer a "find similar" feature.
 */

import { db } from "~/server/db";
import { createDocument, updateDocument } from "./client";

// ---------------------------------------------------------------------------
// Document builder
// ---------------------------------------------------------------------------

/**
 * Convert a RegulatoryChange (with source) into a Senso document payload.
 * We combine raw content + AI summary so Senso can answer questions about
 * both the original text and the plain-English interpretation.
 */
function buildDocumentPayload(change: {
  title: string;
  url: string;
  rawContent: string;
  diffSummary: string | null;
  impactLevel: string;
  impactRationale: string | null;
  tags: string[];
  publishedAt: Date | null;
  scrapedAt: Date;
  source: { name: string; slug: string };
}) {
  const summary = change.diffSummary
    ? `\n\nAI Summary:\n${change.diffSummary}\n\nImpact: ${change.impactLevel} — ${change.impactRationale ?? ""}`
    : "";

  const content = [
    `Source: ${change.source.name}`,
    `Title: ${change.title}`,
    `URL: ${change.url}`,
    `Published: ${change.publishedAt?.toISOString() ?? "unknown"}`,
    `Impact Level: ${change.impactLevel}`,
    `Tags: ${change.tags.join(", ")}`,
    "",
    change.rawContent,
    summary,
  ]
    .join("\n")
    .trim();

  return {
    title: `[${change.source.name}] ${change.title}`,
    content,
    metadata: {
      source: change.source.slug,
      sourceName: change.source.name,
      url: change.url,
      impactLevel: change.impactLevel,
      tags: change.tags,
      scrapedAt: change.scrapedAt.toISOString(),
      ...(change.publishedAt && {
        publishedAt: change.publishedAt.toISOString(),
      }),
    },
  };
}

// ---------------------------------------------------------------------------
// Single-change sync
// ---------------------------------------------------------------------------

/**
 * Sync one RegulatoryChange to Senso by its DB id.
 * - Creates the Senso doc if sensoDocId is null
 * - Replaces it if sensoDocId already exists (keeps embeddings fresh)
 * - Writes sensoDocId + sensoSyncedAt back to the DB
 */
export async function syncChangeToSenso(changeId: string): Promise<void> {
  const change = await db.regulatoryChange.findUnique({
    where: { id: changeId },
    include: { source: true },
  });

  if (!change) throw new Error(`RegulatoryChange not found: ${changeId}`);

  const payload = buildDocumentPayload(change);

  const sensoDocId = change.sensoDocId
    ? await updateDocument(change.sensoDocId, payload)
    : await createDocument(payload);

  await db.regulatoryChange.update({
    where: { id: changeId },
    data: {
      sensoDocId,
      sensoSyncedAt: new Date(),
    },
  });
}

// ---------------------------------------------------------------------------
// Batch sync
// ---------------------------------------------------------------------------

/**
 * Sync all changes for a source slug that haven't been sent to Senso yet.
 * Only syncs changes that already have a diffSummary (i.e. AI step is done).
 * Called at the end of each cron pipeline run.
 *
 * Returns the count of successfully synced documents.
 */
export async function syncPendingChangesToSenso(
  sourceSlug: string,
): Promise<number> {
  const changes = await db.regulatoryChange.findMany({
    where: {
      source: { slug: sourceSlug },
      sensoDocId: null,        // not yet in Senso
      diffSummary: { not: null }, // AI step must be complete first
    },
    orderBy: { scrapedAt: "desc" },
    take: 50,
    select: { id: true },
  });

  let synced = 0;
  for (const { id } of changes) {
    try {
      await syncChangeToSenso(id);
      synced++;
    } catch (err) {
      console.error(`Senso sync failed for change ${id}:`, err);
    }
  }

  return synced;
}

// ---------------------------------------------------------------------------
// Search helper (used by tRPC router in Component 6)
// ---------------------------------------------------------------------------

export { searchDocuments } from "./client";
