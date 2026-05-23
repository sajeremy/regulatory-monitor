/**
 * tRPC router — Subscription
 *
 * Manages user plan state. MPP webhooks (Component 7) write the actual
 * plan/credit data; these procedures expose it to the front-end.
 *
 * Procedures:
 *   subscriptions.getMyPlan     — current plan + credits for a user email
 *   subscriptions.checkAccess   — can this user read a full report?
 *   subscriptions.addCredits    — manual credit top-up (admin / testing)
 *   subscriptions.watchSource   — toggle a source slug in watchedSourceSlugs
 */

import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";

const VALID_SLUGS = ["cfpb", "sec", "fdic", "nydfs", "ca-dfpi"] as const;

export const subscriptionsRouter = createTRPCRouter({
  /**
   * Return the active subscription for a user email.
   * Creates a FREE subscription on first call (lazy registration).
   */
  getMyPlan: publicProcedure
    .input(z.object({ userEmail: z.string().email() }))
    .query(async ({ ctx, input }) => {
      let sub = await ctx.db.subscription.findFirst({
        where: { userEmail: input.userEmail, status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
      });

      // Lazy-create a FREE subscription on first visit
      if (!sub) {
        sub = await ctx.db.subscription.create({
          data: {
            userEmail: input.userEmail,
            plan: "FREE",
            status: "ACTIVE",
            reportCredits: 0,
            watchedSourceSlugs: [],
          },
        });
      }

      return {
        id: sub.id,
        plan: sub.plan,
        status: sub.status,
        reportCredits: sub.reportCredits,
        watchedSourceSlugs: sub.watchedSourceSlugs,
        expiresAt: sub.expiresAt,
      };
    }),

  /**
   * Quick boolean — can this user access a full report right now?
   * Used by the UI to show/hide the paywall CTA without a full .get call.
   */
  checkAccess: publicProcedure
    .input(z.object({ userEmail: z.string().email() }))
    .query(async ({ ctx, input }) => {
      const sub = await ctx.db.subscription.findFirst({
        where: { userEmail: input.userEmail, status: "ACTIVE" },
        select: { plan: true, reportCredits: true },
      });

      if (!sub) return { canAccess: false, reason: "no_subscription" as const };

      if (sub.plan === "MONTHLY") {
        return { canAccess: true, reason: "monthly_plan" as const };
      }

      if (sub.plan === "PAY_PER_REPORT" && sub.reportCredits > 0) {
        return {
          canAccess: true,
          reason: "has_credits" as const,
          creditsRemaining: sub.reportCredits,
        };
      }

      return {
        canAccess: false,
        reason:
          sub.plan === "PAY_PER_REPORT"
            ? ("no_credits" as const)
            : ("free_plan" as const),
      };
    }),

  /**
   * Add report credits to a subscription.
   * Called by the MPP webhook in Component 7 after a successful purchase.
   * Exposed here for testing / manual top-ups.
   */
  addCredits: publicProcedure
    .input(
      z.object({
        userEmail: z.string().email(),
        credits: z.number().int().positive(),
        mppSubscriptionId: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const sub = await ctx.db.subscription.findFirst({
        where: { userEmail: input.userEmail, status: "ACTIVE" },
      });

      if (!sub) {
        // Auto-create PAY_PER_REPORT subscription
        return ctx.db.subscription.create({
          data: {
            userEmail: input.userEmail,
            plan: "PAY_PER_REPORT",
            status: "ACTIVE",
            reportCredits: input.credits,
            watchedSourceSlugs: [],
            mppSubscriptionId: input.mppSubscriptionId,
          },
        });
      }

      return ctx.db.subscription.update({
        where: { id: sub.id },
        data: {
          plan: "PAY_PER_REPORT",
          reportCredits: { increment: input.credits },
          ...(input.mppSubscriptionId && {
            mppSubscriptionId: input.mppSubscriptionId,
          }),
        },
      });
    }),

  /**
   * Toggle a source slug in the user's watchedSourceSlugs list.
   * FREE users can watch sources — they just won't see full reports.
   */
  watchSource: publicProcedure
    .input(
      z.object({
        userEmail: z.string().email(),
        slug: z.enum(VALID_SLUGS),
        watch: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const sub = await ctx.db.subscription.findFirst({
        where: { userEmail: input.userEmail, status: "ACTIVE" },
      });

      if (!sub) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Subscription not found",
        });
      }

      const current = new Set(sub.watchedSourceSlugs);
      if (input.watch) {
        current.add(input.slug);
      } else {
        current.delete(input.slug);
      }

      return ctx.db.subscription.update({
        where: { id: sub.id },
        data: { watchedSourceSlugs: Array.from(current) },
        select: { watchedSourceSlugs: true },
      });
    }),
});
