/**
 * Page fetcher — wraps direct HTTP fetch with appropriate headers.
 *
 * Government regulatory sites (CFPB, FDIC, NYDFS, CA-DFPI) are publicly
 * accessible and don't block scrapers. SEC requires a User-Agent that
 * includes a contact email per their fair-access policy.
 *
 * The Nimble proxy API (api.nimbleway.com/v1/realtime) was removed from
 * their platform — its endpoint returns 404. Direct fetch works for all
 * five regulatory sources we monitor.
 *
 * The function signature is intentionally kept identical to the old
 * nimbleFetch() so callers (cfpb.ts, sec.ts, etc.) need no changes.
 */

import { env } from "~/env";

const USER_AGENT = `regulatory-monitor/1.0 (contact: ${env.CONTACT_EMAIL})`;

interface FetchOptions {
  url: string;
  /** Unused — kept for API compatibility with previous Nimble client */
  render?: boolean;
  /** Unused — kept for API compatibility */
  country?: string;
}

/**
 * Fetch a regulatory page and return its raw HTML.
 * Uses a descriptive User-Agent that satisfies SEC's fair-access policy.
 */
export async function nimbleFetch(options: FetchOptions): Promise<string> {
  const { url } = options;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.5",
    },
    // Follow redirects automatically (fetch default)
  });

  if (!response.ok) {
    throw new Error(
      `Fetch error: ${response.status} ${response.statusText} for ${url}`,
    );
  }

  return response.text();
}
