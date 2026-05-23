"use client";

import { useState } from "react";
import { api } from "~/trpc/react";
import { useEmail } from "./use-email";
import { useDemo } from "./use-demo";
import { ChangeCard } from "./change-card";
import { FeedFilters } from "./feed-filters";

type ImpactLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export function FeedPage() {
  const { email, setEmail, loaded: emailLoaded } = useEmail();
  const { demo, loaded: demoLoaded, enableDemo, disableDemo } = useDemo();
  const [sourceSlug, setSourceSlug] = useState<string | undefined>();
  const [impactLevel, setImpactLevel] = useState<ImpactLevel | undefined>();
  const [emailDraft, setEmailDraft] = useState("");

  const loaded = emailLoaded && demoLoaded;

  const { data, isLoading } = api.changes.list.useQuery(
    {
      limit: 25,
      userEmail: email ?? undefined,
      sourceSlug,
      impactLevel,
      isDemo: demo,
    },
    { enabled: loaded },
  );

  const items = data?.items ?? [];
  const plan = data?.plan ?? "FREE";
  const credits = data?.reportCredits ?? 0;
  const accessGranted =
    demo || plan === "MONTHLY" || (plan === "PAY_PER_REPORT" && credits > 0);

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      {/* Email signup banner */}
      {loaded && !email && (
        <div className="border-b border-slate-800 bg-slate-900 px-4 py-3">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3">
            <p className="text-sm text-slate-400">
              Enter your email to track your plan and unlock reports.
            </p>
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const val = emailDraft.trim();
                if (val.includes("@")) setEmail(val);
              }}
            >
              <input
                type="email"
                value={emailDraft}
                onChange={(e) => setEmailDraft(e.target.value)}
                placeholder="you@example.com"
                className="w-52 rounded border border-slate-700 bg-slate-800 px-3 py-1 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Set email
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Demo mode banner */}
      {demo && (
        <div className="border-b border-amber-800/50 bg-amber-950/50 px-4 py-2">
          <div className="mx-auto flex max-w-5xl items-center justify-between">
            <p className="text-xs text-amber-300">
              👁 <span className="font-semibold">Demo mode</span> — full AI
              summaries unlocked. Upgrade to get real-time alerts.
            </p>
            <button
              onClick={disableDemo}
              className="text-xs text-amber-500 underline underline-offset-2 hover:text-amber-300 transition-colors"
            >
              Exit demo
            </button>
          </div>
        </div>
      )}

      {/* Page header */}
      <div className="border-b border-slate-800 px-4 py-6">
        <div className="mx-auto max-w-5xl">
          <h1 className="text-2xl font-bold text-white">Regulatory Changes</h1>
          <p className="mt-1 text-sm text-slate-400">
            Latest updates from CFPB, SEC, FDIC, NYDFS, and CA DFPI — AI
            summaries on every change.
          </p>
          {plan !== "FREE" && !demo && (
            <p className="mt-1 text-xs text-blue-400">
              {plan === "MONTHLY"
                ? "✓ Monthly plan — unlimited report access"
                : `${credits} report credit${credits !== 1 ? "s" : ""} remaining`}
            </p>
          )}
          {plan === "FREE" && !demo && loaded && (
            <button
              onClick={enableDemo}
              className="mt-2 text-xs text-slate-500 underline underline-offset-2 hover:text-slate-300 transition-colors"
            >
              👁 Try demo — see full AI summaries without payment
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="mx-auto max-w-5xl px-4 py-6">
        {/* Filters */}
        <div className="mb-6">
          <FeedFilters
            sourceSlug={sourceSlug}
            impactLevel={impactLevel}
            onSourceChange={setSourceSlug}
            onImpactChange={(l) => setImpactLevel(l as ImpactLevel | undefined)}
          />
        </div>

        {/* Feed */}
        {isLoading ? (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-lg bg-slate-900"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="py-24 text-center">
            <p className="text-4xl mb-3">📭</p>
            <p className="text-slate-500">
              No changes found.{" "}
              {sourceSlug ?? impactLevel
                ? "Try clearing the filters."
                : "The scrapers haven't run yet — trigger a cron manually to populate data."}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {items.map((item) => (
              <ChangeCard
                key={item.id}
                id={item.id}
                title={item.title}
                impactLevel={item.impactLevel}
                tags={item.tags}
                publishedAt={item.publishedAt}
                scrapedAt={item.scrapedAt}
                source={item.source}
                diffSummary={
                  "diffSummary" in item
                    ? (item.diffSummary as string | null)
                    : null
                }
                accessGranted={accessGranted}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
