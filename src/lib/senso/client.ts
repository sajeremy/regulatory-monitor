/**
 * Senso SDK REST client
 * Base URL : https://sdk.senso.ai/api/v1
 * Auth     : X-API-Key header
 * Docs     : https://docs.senso.ai/api-reference
 */

import { env } from "~/env";

export const SENSO_BASE = "https://sdk.senso.ai/api/v1";

// ---------------------------------------------------------------------------
// Types mirroring Senso's API shapes
// ---------------------------------------------------------------------------

export interface SensoDocument {
  id: string;
  title: string;
  content: string;
  metadata?: Record<string, string | string[]>;
}

export interface SensoUpsertPayload {
  title: string;
  content: string;           // plain text sent to Senso's embedder
  metadata?: Record<string, string | string[]>;
}

export interface SensoSearchPayload {
  query: string;
  topK?: number;             // number of results (default 5)
}

export interface SensoSearchResult {
  id: string;
  title: string;
  content: string;
  score: number;
  metadata?: Record<string, string | string[]>;
}

// ---------------------------------------------------------------------------
// Low-level fetch wrapper
// ---------------------------------------------------------------------------

async function sensoFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const url = `${SENSO_BASE}${path}`;

  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": env.SENSO_API_KEY,
      "X-Org-Id": env.SENSO_ORG_ID,
      ...options.headers,
    },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Senso API ${res.status} on ${path}: ${body}`);
  }

  return res.json() as Promise<T>;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Upload a new document to the Senso knowledge base.
 * Returns the Senso-assigned document ID.
 */
export async function createDocument(
  payload: SensoUpsertPayload,
): Promise<string> {
  const data = await sensoFetch<{ id: string }>("/content", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return data.id;
}

/**
 * Replace an existing document (delete + recreate keeps embeddings fresh).
 * Falls back to create if deletion fails (e.g. doc was already removed).
 */
export async function updateDocument(
  sensoDocId: string,
  payload: SensoUpsertPayload,
): Promise<string> {
  // Best-effort delete — ignore errors
  await sensoFetch(`/content/${sensoDocId}`, { method: "DELETE" }).catch(
    () => null,
  );
  return createDocument(payload);
}

/**
 * Semantic search across the Senso knowledge base.
 */
export async function searchDocuments(
  payload: SensoSearchPayload,
): Promise<SensoSearchResult[]> {
  const data = await sensoFetch<{ results: SensoSearchResult[] }>("/search", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return data.results ?? [];
}
