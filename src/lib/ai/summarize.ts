/**
 * Component 4 — OpenAI impact summarizer
 *
 * Takes raw scraped text from a regulatory document and returns a structured
 * plain-English analysis that gets stored back on the RegulatoryChange row.
 *
 * Uses GPT-4o with JSON structured outputs so the response is always
 * parse-safe — no brittle regex needed.
 */

import OpenAI from "openai";
import { env } from "~/env";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ImpactLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface SummaryResult {
  diffSummary: string;       // 2–4 sentence plain-English explanation
  impactLevel: ImpactLevel;  // severity rating
  impactRationale: string;   // one sentence explaining the rating
  tags: string[];            // regulatory topic tags, e.g. ["mortgage","TILA"]
}

// ---------------------------------------------------------------------------
// OpenAI client (singleton)
// ---------------------------------------------------------------------------

let _client: OpenAI | null = null;
function getClient(): OpenAI {
  _client ??= new OpenAI({ apiKey: env.OPENAI_API_KEY });
  return _client;
}

// ---------------------------------------------------------------------------
// Prompt
// ---------------------------------------------------------------------------

const SYSTEM_PROMPT = `You are a regulatory compliance analyst specialising in US financial regulation.
Your job is to read scraped text from a regulatory body's website and produce a concise, structured analysis for compliance teams.

Rules:
- diffSummary: 2–4 sentences in plain English. Explain WHAT changed, WHO it affects, and WHEN it takes effect (if mentioned). No jargon.
- impactLevel: choose ONE — LOW (informational/routine), MEDIUM (process change required), HIGH (significant compliance action needed), CRITICAL (immediate action, enforcement risk, or major rule change).
- impactRationale: one sentence justifying the impact level choice.
- tags: 2–6 short topic tags relevant to the document (e.g. "mortgage", "TILA", "enforcement", "fair-lending", "crypto", "BSA/AML"). Lowercase, hyphenated if multi-word.

Always respond with valid JSON matching the schema exactly.`;

const USER_PROMPT = (source: string, title: string, content: string) =>
  `Regulatory source: ${source}
Document title: ${title}

Scraped content:
"""
${content.slice(0, 6000)}
"""

Analyse this document and return the structured JSON.`;

// ---------------------------------------------------------------------------
// JSON schema for structured outputs
// ---------------------------------------------------------------------------

const RESPONSE_SCHEMA: OpenAI.ResponseFormatJSONSchema = {
  type: "json_schema",
  json_schema: {
    name: "regulatory_summary",
    strict: true,
    schema: {
      type: "object",
      properties: {
        diffSummary: { type: "string" },
        impactLevel: {
          type: "string",
          enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
        },
        impactRationale: { type: "string" },
        tags: {
          type: "array",
          items: { type: "string" },
        },
      },
      required: ["diffSummary", "impactLevel", "impactRationale", "tags"],
      additionalProperties: false,
    },
  },
};

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------

/**
 * Generate a plain-English impact summary for one regulatory document.
 *
 * @param sourceName  Human-readable source name, e.g. "CFPB"
 * @param title       Document title
 * @param rawContent  Full scraped text (truncated to 6000 chars internally)
 */
export async function summariseChange(
  sourceName: string,
  title: string,
  rawContent: string,
): Promise<SummaryResult> {
  const client = getClient();

  const completion = await client.chat.completions.create({
    model: "gpt-4o",
    temperature: 0.2,   // low temperature = consistent, factual output
    response_format: RESPONSE_SCHEMA,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: USER_PROMPT(sourceName, title, rawContent) },
    ],
  });

  const raw = completion.choices[0]?.message?.content;
  if (!raw) throw new Error("OpenAI returned empty content");

  const parsed = JSON.parse(raw) as SummaryResult;

  // Validate impact level is one of our enum values
  const validLevels: ImpactLevel[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
  if (!validLevels.includes(parsed.impactLevel)) {
    parsed.impactLevel = "MEDIUM"; // safe fallback
  }

  return parsed;
}

// ---------------------------------------------------------------------------
// DB integration helper
// ---------------------------------------------------------------------------

import { db } from "~/server/db";

/**
 * Summarise a RegulatoryChange by its ID and write results back to the DB.
 * Idempotent — skips rows that already have a diffSummary.
 */
export async function summariseChangeById(changeId: string): Promise<void> {
  const change = await db.regulatoryChange.findUnique({
    where: { id: changeId },
    include: { source: true },
  });

  if (!change) throw new Error(`RegulatoryChange not found: ${changeId}`);
  if (change.diffSummary) return; // already summarised — skip

  const result = await summariseChange(
    change.source.name,
    change.title,
    change.rawContent,
  );

  await db.regulatoryChange.update({
    where: { id: changeId },
    data: {
      diffSummary: result.diffSummary,
      impactLevel: result.impactLevel,
      impactRationale: result.impactRationale,
      tags: result.tags,
    },
  });
}

/**
 * Summarise all unsummarised changes for a given source slug.
 * Called after each scrape run to process the new batch.
 */
export async function summarisePendingChanges(sourceSlug: string): Promise<number> {
  const changes = await db.regulatoryChange.findMany({
    where: {
      source: { slug: sourceSlug },
      diffSummary: null,
    },
    orderBy: { scrapedAt: "desc" },
    take: 20, // process at most 20 per run to stay within rate limits
  });

  let processed = 0;
  for (const change of changes) {
    try {
      await summariseChangeById(change.id);
      processed++;
    } catch (err) {
      console.error(`Failed to summarise change ${change.id}:`, err);
    }
  }

  return processed;
}
