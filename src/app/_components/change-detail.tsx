"use client";

import Link from "next/link";
import { api } from "~/trpc/react";
import { useEmail } from "./use-email";
import { useDemo } from "./use-demo";
import { ImpactBadge } from "./impact-badge";
import { PaywallCta } from "./paywall-cta";

export function ChangeDetail({ id }: { id: string }) {
  const { email, loaded: emailLoaded } = useEmail();
  const { demo, loaded: demoLoaded, disableDemo } = useDemo();

  const loaded = emailLoaded && demoLoaded;

  const { data, isLoading, error, refetch } = api.changes.get.useQuery(
    { id, userEmail: email ?? undefined, isDemo: demo },
    { enabled: loaded, retry: false },
  );

  if (isLoading) return <Skeleton />;

  // FORBIDDEN = PAY_PER_REPORT with 0 credits — show paywall
  const isForbidden = error?.data?.code === "FORBIDDEN";
  const isNotFound = error?.data?.code === "NOT_FOUND";

  if (isNotFound) {
    return (
      <Shell>
        <div className="py-24 text-center">
          <p className="text-4xl mb-3">🔍</p>
          <p className="text-slate-400">Change not found.</p>
          <Link href="/" className="mt-4 inline-block text-blue-400 hover:text-blue-300">
            ← Back to feed
          </Link>
        </div>
      </Shell>
    );
  }

  if (error && !isForbidden) {
    return (
      <Shell>
        <div className="py-24 text-center">
          <p className="text-4xl mb-3">⚠️</p>
          <p className="text-slate-400">{error.message}</p>
          <Link href="/" className="mt-4 inline-block text-blue-400 hover:text-blue-300">
            ← Back to feed
          </Link>
        </div>
      </Shell>
    );
  }

  // Show paywall for forbidden or FREE users (accessGranted=false)
  if (isForbidden || (data && !data.accessGranted)) {
    const item = data;
    return (
      <Shell>
        {item && (
          <>
            <MetaRow
              sourceName={item.source.name}
              impactLevel={item.impactLevel}
              date={item.publishedAt ?? item.scrapedAt}
            />
            <h1 className="mb-4 text-2xl font-bold leading-snug text-white">
              {item.title}
            </h1>
            {item.tags.length > 0 && <Tags tags={item.tags} />}
          </>
        )}
        {isForbidden && (
          <p className="mb-4 text-sm text-yellow-400">
            ⚠ You have no report credits remaining.
          </p>
        )}
        <PaywallCta changeId={id} onDemoEnabled={() => void refetch()} />
      </Shell>
    );
  }

  if (!data) return null;

  const date = data.publishedAt ?? data.scrapedAt;

  return (
    <Shell>
      {/* Demo mode banner */}
      {demo && (
        <div className="mb-6 flex items-center justify-between rounded-lg border border-amber-700/60 bg-amber-950/40 px-4 py-3 text-sm">
          <div className="flex items-center gap-2 text-amber-300">
            <span>👁</span>
            <span>
              <span className="font-semibold">Demo mode</span> — viewing full
              report without payment. Upgrade to get ongoing alerts.
            </span>
          </div>
          <button
            onClick={() => {
              disableDemo();
              void refetch();
            }}
            className="ml-4 shrink-0 text-xs text-amber-500 underline underline-offset-2 hover:text-amber-300 transition-colors"
          >
            Exit demo
          </button>
        </div>
      )}

      <MetaRow
        sourceName={data.source.name}
        impactLevel={data.impactLevel}
        date={date}
      />

      <h1 className="mb-4 text-2xl font-bold leading-snug text-white">
        {data.title}
      </h1>

      {data.tags.length > 0 && <Tags tags={data.tags} />}

      {/* AI Summary section */}
      {"diffSummary" in data && data.diffSummary ? (
        <section className="mb-6 rounded-lg border border-slate-700 bg-slate-900 p-5">
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-blue-400">
            AI Impact Summary
          </p>
          <p className="text-sm leading-relaxed text-slate-200">
            {data.diffSummary as string}
          </p>
          {"impactRationale" in data && data.impactRationale && (
            <p className="mt-3 text-xs italic text-slate-500">
              {data.impactRationale as string}
            </p>
          )}
        </section>
      ) : (
        <section className="mb-6 rounded-lg border border-slate-700 bg-slate-900/50 p-5">
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-slate-500">
            AI Summary
          </p>
          <p className="text-sm text-slate-500">
            AI analysis is being processed — check back shortly.
          </p>
        </section>
      )}

      {/* Raw content */}
      {"rawContent" in data && data.rawContent && (
        <section className="mb-6">
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-slate-500">
            Original Text
          </p>
          <div className="max-h-96 overflow-y-auto rounded-lg border border-slate-800 bg-slate-900 p-4 text-xs leading-relaxed whitespace-pre-wrap text-slate-400">
            {data.rawContent as string}
          </div>
        </section>
      )}

      {/* Source link */}
      <a
        href={data.url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-sm text-blue-400 hover:text-blue-300"
      >
        View original source ↗
      </a>
    </Shell>
  );
}

// ── Sub-components ──────────────────────────────────────────────────────────

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto max-w-3xl px-4 py-8">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"
        >
          ← Back to feed
        </Link>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

function MetaRow({
  sourceName,
  impactLevel,
  date,
}: {
  sourceName: string;
  impactLevel: string;
  date: Date | string;
}) {
  const formatted = new Date(date).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <span className="text-sm font-semibold text-blue-400">{sourceName}</span>
      <ImpactBadge level={impactLevel} />
      <span className="text-sm text-slate-500">{formatted}</span>
    </div>
  );
}

function Tags({ tags }: { tags: string[] }) {
  return (
    <div className="mb-5 flex flex-wrap gap-2">
      {tags.map((t) => (
        <span
          key={t}
          className="rounded-full bg-slate-800 px-3 py-0.5 text-xs text-slate-400"
        >
          {t}
        </span>
      ))}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="min-h-screen bg-slate-950">
      <div className="mx-auto max-w-3xl px-4 py-8">
        <div className="mb-6 h-4 w-24 animate-pulse rounded bg-slate-800" />
        <div className="mt-4 mb-4 h-6 w-40 animate-pulse rounded bg-slate-800" />
        <div className="mb-4 h-8 w-3/4 animate-pulse rounded bg-slate-800" />
        <div className="h-48 animate-pulse rounded-lg bg-slate-900" />
      </div>
    </div>
  );
}
