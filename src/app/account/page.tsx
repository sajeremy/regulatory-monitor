"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api } from "~/trpc/react";
import { useEmail } from "~/app/_components/use-email";

const SOURCES = [
  { slug: "cfpb", name: "Consumer Financial Protection Bureau", abbr: "CFPB" },
  { slug: "sec", name: "Securities & Exchange Commission", abbr: "SEC" },
  { slug: "fdic", name: "Federal Deposit Insurance Corp.", abbr: "FDIC" },
  { slug: "nydfs", name: "NY Dept of Financial Services", abbr: "NYDFS" },
  {
    slug: "ca-dfpi",
    name: "CA Dept of Financial Protection & Innovation",
    abbr: "CA DFPI",
  },
] as const;

type SourceSlug = (typeof SOURCES)[number]["slug"];

const PLAN_STYLES = {
  FREE: "bg-slate-700 text-slate-200",
  PAY_PER_REPORT: "bg-blue-900 text-blue-200",
  MONTHLY: "bg-violet-900 text-violet-200",
};

const PLAN_LABEL = {
  FREE: "Free",
  PAY_PER_REPORT: "Pay Per Report",
  MONTHLY: "Monthly",
};

export default function AccountPage() {
  const { email, setEmail, loaded } = useEmail();
  const searchParams = useSearchParams();
  const paymentStatus = searchParams.get("payment"); // "success" | "cancelled"

  const [checkoutLoading, setCheckoutLoading] = useState<
    "PAY_PER_REPORT" | "MONTHLY" | null
  >(null);

  const {
    data: sub,
    isLoading,
    refetch,
  } = api.subscriptions.getMyPlan.useQuery(
    { userEmail: email! },
    { enabled: loaded && !!email },
  );

  const watchMutation = api.subscriptions.watchSource.useMutation({
    onSuccess: () => refetch(),
  });

  async function checkout(plan: "PAY_PER_REPORT" | "MONTHLY") {
    if (!email) return;
    setCheckoutLoading(plan);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userEmail: email, plan }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (data.url) {
        window.location.href = data.url;
      } else {
        alert(data.error ?? "Checkout error. Please try again.");
      }
    } finally {
      setCheckoutLoading(null);
    }
  }

  // Not loaded yet — render nothing to avoid flash
  if (!loaded) return null;

  // No email set
  if (!email) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
        <div className="text-center">
          <p className="mb-4 text-slate-400">
            Set your email first to manage your account.
          </p>
          <Link href="/" className="text-blue-400 hover:text-blue-300">
            ← Back to feed
          </Link>
        </div>
      </div>
    );
  }

  const planKey = (sub?.plan ?? "FREE") as keyof typeof PLAN_STYLES;

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto max-w-2xl px-4 py-8">
        {/* Payment status banner */}
        {paymentStatus === "success" && (
          <div className="mb-6 rounded-lg border border-green-700 bg-green-950 px-4 py-3 text-sm text-green-300">
            ✓ Payment successful! Your plan has been updated. It may take a
            moment to reflect.
          </div>
        )}
        {paymentStatus === "cancelled" && (
          <div className="mb-6 rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-slate-400">
            Checkout cancelled — no charge was made.
          </div>
        )}

        {/* Header */}
        <div className="mb-8 flex items-start justify-between">
          <div>
            <Link
              href="/"
              className="text-sm text-slate-400 hover:text-white"
            >
              ← Back to feed
            </Link>
            <h1 className="mt-2 text-2xl font-bold">My Account</h1>
            <p className="mt-1 text-sm text-slate-400">{email}</p>
          </div>
          <button
            onClick={() => {
              if (confirm("Sign out? Your email will be cleared.")) {
                setEmail(null);
                window.location.href = "/";
              }
            }}
            className="text-xs text-slate-600 hover:text-slate-400"
          >
            Sign out
          </button>
        </div>

        {/* ── Current plan card ── */}
        <section className="mb-5 rounded-lg border border-slate-800 bg-slate-900 p-5">
          <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-500">
            Current Plan
          </p>
          {isLoading ? (
            <div className="h-7 w-32 animate-pulse rounded bg-slate-800" />
          ) : (
            <div className="flex flex-wrap items-center gap-4">
              <span
                className={`rounded px-3 py-1 text-sm font-semibold ${PLAN_STYLES[planKey]}`}
              >
                {PLAN_LABEL[planKey]}
              </span>
              {sub?.plan === "PAY_PER_REPORT" && (
                <span className="text-sm text-slate-300">
                  {sub.reportCredits} report credit
                  {sub.reportCredits !== 1 ? "s" : ""} remaining
                </span>
              )}
              {sub?.plan === "MONTHLY" && (
                <span className="text-sm text-slate-400">
                  Unlimited access
                </span>
              )}
              {sub?.plan === "FREE" && (
                <span className="text-sm text-slate-400">
                  Headlines only — upgrade to read full reports
                </span>
              )}
            </div>
          )}
        </section>

        {/* ── Upgrade section (hidden for MONTHLY) ── */}
        {sub?.plan !== "MONTHLY" && (
          <section className="mb-5 rounded-lg border border-slate-800 bg-slate-900 p-5">
            <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-500">
              Upgrade
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                onClick={() => checkout("PAY_PER_REPORT")}
                disabled={!!checkoutLoading}
                className="flex-1 rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
              >
                {checkoutLoading === "PAY_PER_REPORT"
                  ? "Redirecting…"
                  : "Buy 1 Report — $4.99"}
              </button>
              <button
                onClick={() => checkout("MONTHLY")}
                disabled={!!checkoutLoading}
                className="flex-1 rounded-lg border border-slate-600 bg-slate-800 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-700 disabled:opacity-50"
              >
                {checkoutLoading === "MONTHLY"
                  ? "Redirecting…"
                  : "Monthly Plan — $29/mo"}
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Payments via Stripe — cancel monthly anytime.
            </p>
          </section>
        )}

        {/* ── Watched sources ── */}
        <section className="rounded-lg border border-slate-800 bg-slate-900 p-5">
          <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-500">
            Watched Sources
          </p>
          <p className="mb-4 text-xs text-slate-500">
            Toggle which regulators you follow. (Filtering coming soon.)
          </p>
          <div className="space-y-1">
            {SOURCES.map((source) => {
              const watched =
                sub?.watchedSourceSlugs?.includes(source.slug) ?? false;
              const isPending = watchMutation.isPending;

              return (
                <label
                  key={source.slug}
                  className="-mx-2 flex cursor-pointer items-center gap-3 rounded px-2 py-2 transition-colors hover:bg-slate-800"
                >
                  <input
                    type="checkbox"
                    checked={watched}
                    disabled={isPending || isLoading}
                    onChange={(e) => {
                      watchMutation.mutate({
                        userEmail: email,
                        slug: source.slug as SourceSlug,
                        watch: e.target.checked,
                      });
                    }}
                    className="h-4 w-4 rounded border-slate-600 bg-slate-800 accent-blue-500"
                  />
                  <div>
                    <p className="text-sm text-white">{source.name}</p>
                    <p className="text-xs text-slate-500">{source.slug}</p>
                  </div>
                  <span className="ml-auto text-xs font-mono text-slate-600">
                    {source.abbr}
                  </span>
                </label>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
