/**
 * tRPC router — RegulatoryChange
 *
 * Paywall logic (enforced here, not in the UI):
 *   FREE            → headline fields only (no diffSummary)
 *   PAY_PER_REPORT  → burns 1 credit, unlocks full report
 *   MONTHLY         → unlimited full reports
 *
 * Procedures:
 *   changes.list    — paginated feed, headlines for FREE users
 *   changes.get     — single change; full report gated by plan
 *   changes.search  — semantic search via Senso KB
 */

import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { type PrismaClient } from "../../../../generated/prisma";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import { searchDocuments } from "~/lib/senso/sync";

// ---------------------------------------------------------------------------
// Shared field selects
// ---------------------------------------------------------------------------

/** Fields always visible to any user (FREE tier) */
const HEADLINE_SELECT = {
  id: true,
  title: true,
  url: true,
  impactLevel: true,
  tags: true,
  publishedAt: true,
  scrapedAt: true,
  source: { select: { slug: true, name: true } },
} as const;

/** Additional fields unlocked for paid users */
const FULL_REPORT_SELECT = {
  ...HEADLINE_SELECT,
  diffSummary: true,
  impactRationale: true,
  rawContent: true,
  sensoDocId: true,
} as const;

// ---------------------------------------------------------------------------
// Plan check helper
// ---------------------------------------------------------------------------

type Plan = "FREE" | "PAY_PER_REPORT" | "MONTHLY";
type SubscriptionStatus = "ACTIVE" | "CANCELLED" | "EXPIRED" | "PAST_DUE";

interface PlanInfo {
  plan: Plan;
  status: SubscriptionStatus;
  reportCredits: number;
}

async function getPlanForEmail(
  db: PrismaClient,
  email: string | undefined,
): Promise<PlanInfo> {
  if (!email) return { plan: "FREE", status: "ACTIVE", reportCredits: 0 };

  const sub = await db.subscription.findFirst({
    where: { userEmail: email, status: "ACTIVE" },
    select: { plan: true, status: true, reportCredits: true },
    orderBy: { createdAt: "desc" },
  });

  if (!sub) return { plan: "FREE", status: "ACTIVE", reportCredits: 0 };

  return {
    plan: sub.plan as Plan,
    status: sub.status as SubscriptionStatus,
    reportCredits: sub.reportCredits,
  };
}

function hasFullAccess(planInfo: PlanInfo, isDemo = false): boolean {
  if (isDemo) return true;
  return (
    planInfo.status === "ACTIVE" &&
    (planInfo.plan === "MONTHLY" ||
      (planInfo.plan === "PAY_PER_REPORT" && planInfo.reportCredits > 0))
  );
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

export const changesRouter = createTRPCRouter({
  /**
   * Paginated feed of regulatory changes.
   * FREE users receive headline fields only (no diffSummary).
   */
  list: publicProcedure
    .input(
      z.object({
        // Pagination
        limit: z.number().min(1).max(100).default(20),
        cursor: z.string().optional(), // last change id for cursor pagination

        // Filters
        sourceSlug: z.string().optional(),
        impactLevel: z
          .enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"])
          .optional(),
        since: z.date().optional(),

        // Auth (email identifies the user plan — no session layer yet)
        userEmail: z.string().email().optional(),

        // Demo mode — grants full report access without payment
        isDemo: z.boolean().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const planInfo = await getPlanForEmail(ctx.db, input.userEmail);
      const canSeeFullReport = hasFullAccess(planInfo, input.isDemo);

      const where = {
        ...(input.sourceSlug && {
          source: { slug: input.sourceSlug },
        }),
        ...(input.impactLevel && { impactLevel: input.impactLevel }),
        ...(input.since && { scrapedAt: { gte: input.since } }),
        ...(input.cursor && { id: { lt: input.cursor } }),
      };

      const items = await ctx.db.regulatoryChange.findMany({
        where,
        orderBy: { scrapedAt: "desc" },
        take: input.limit + 1,
        select: canSeeFullReport ? FULL_REPORT_SELECT : HEADLINE_SELECT,
      });

      // Cursor pagination
      let nextCursor: string | undefined;
      if (items.length > input.limit) {
        const next = items.pop();
        nextCursor = next?.id;
      }

      return {
        items,
        nextCursor,
        plan: planInfo.plan,
        reportCredits: planInfo.reportCredits,
        isDemo: input.isDemo ?? false,
      };
    }),

  /**
   * Get a single regulatory change.
   * Full report (diffSummary + rawContent) requires PAY_PER_REPORT or MONTHLY.
   * PAY_PER_REPORT burns 1 credit on access.
   */
  get: publicProcedure
    .input(
      z.object({
        id: z.string(),
        userEmail: z.string().email().optional(),

        // Demo mode — grants full report access without payment
        isDemo: z.boolean().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      // Always fetch the full row; we'll strip fields based on plan
      const change = await ctx.db.regulatoryChange.findUnique({
        where: { id: input.id },
        select: FULL_REPORT_SELECT,
      });

      if (!change) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Change not found" });
      }

      // DEMO MODE — full access, no credits burned
      if (input.isDemo) {
        return { ...change, accessGranted: true, creditsRemaining: null, isDemo: true };
      }

      const planInfo = await getPlanForEmail(ctx.db, input.userEmail);

      // MONTHLY — unrestricted
      if (planInfo.plan === "MONTHLY" && planInfo.status === "ACTIVE") {
        return { ...change, accessGranted: true, creditsRemaining: null, isDemo: false };
      }

      // PAY_PER_REPORT — burn 1 credit
      if (
        planInfo.plan === "PAY_PER_REPORT" &&
        planInfo.status === "ACTIVE" &&
        planInfo.reportCredits > 0 &&
        input.userEmail
      ) {
        await ctx.db.subscription.updateMany({
          where: { userEmail: input.userEmail, status: "ACTIVE" },
          data: { reportCredits: { decrement: 1 } },
        });

        return {
          ...change,
          accessGranted: true,
          creditsRemaining: planInfo.reportCredits - 1,
          isDemo: false,
        };
      }

      // FREE / no credits — return headline only
      if (planInfo.plan === "PAY_PER_REPORT" && planInfo.reportCredits <= 0) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "No report credits remaining. Purchase more to continue.",
        });
      }

      // Default FREE — strip paid fields
      const { diffSummary: _, impactRationale: __, rawContent: ___, sensoDocId: ____, ...headline } = change;
      return { ...headline, accessGranted: false, creditsRemaining: null, isDemo: false };
    }),

  /**
   * Semantic search across the Senso knowledge base.
   * Returns matched change IDs with excerpts.
   * Full access required to view report content in subsequent .get call.
   */
  search: publicProcedure
    .input(
      z.object({
        query: z.string().min(3).max(500),
        topK: z.number().min(1).max(20).default(5),
        userEmail: z.string().email().optional(),
      }),
    )
    .query(async ({ input }) => {
      const results = await searchDocuments({
        query: input.query,
        topK: input.topK,
      });

      return results.map((r) => ({
        sensoDocId: r.id,
        title: r.title,
        score: r.score,
        excerpt: r.content.slice(0, 300),
        metadata: r.metadata,
      }));
    }),
});
