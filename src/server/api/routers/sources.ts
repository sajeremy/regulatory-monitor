/**
 * tRPC router — WatchedSource
 *
 * Procedures:
 *   sources.list   — all active regulatory sources (public)
 *   sources.get    — single source by slug (public)
 */

import { z } from "zod";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";

export const sourcesRouter = createTRPCRouter({
  /** List all active regulatory sources */
  list: publicProcedure.query(async ({ ctx }) => {
    return ctx.db.watchedSource.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        slug: true,
        name: true,
        baseUrl: true,
        frequency: true,
        lastScrapedAt: true,
        _count: { select: { changes: true } },
      },
    });
  }),

  /** Get a single source by slug */
  get: publicProcedure
    .input(z.object({ slug: z.string() }))
    .query(async ({ ctx, input }) => {
      const source = await ctx.db.watchedSource.findUnique({
        where: { slug: input.slug },
        select: {
          id: true,
          slug: true,
          name: true,
          baseUrl: true,
          scrapeUrl: true,
          frequency: true,
          isActive: true,
          lastScrapedAt: true,
          _count: { select: { changes: true } },
        },
      });
      if (!source) throw new Error(`Source not found: ${input.slug}`);
      return source;
    }),
});
