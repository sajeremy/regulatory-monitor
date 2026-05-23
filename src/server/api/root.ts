import { createCallerFactory, createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import { changesRouter } from "~/server/api/routers/changes";
import { sourcesRouter } from "~/server/api/routers/sources";
import { subscriptionsRouter } from "~/server/api/routers/subscriptions";

export const appRouter = createTRPCRouter({
  health: publicProcedure.query(() => ({
    ok: true,
    ts: new Date().toISOString(),
  })),

  changes: changesRouter,
  sources: sourcesRouter,
  subscriptions: subscriptionsRouter,
});

export type AppRouter = typeof appRouter;
export const createCaller = createCallerFactory(appRouter);
