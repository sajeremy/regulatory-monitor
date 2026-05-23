"use client";

import { useState } from "react";
import { useEmail } from "./use-email";
import { useDemo } from "./use-demo";

interface PaywallCtaProps {
  /** Pass the change ID in case we want to deep-link post-purchase */
  changeId?: string;
  /** Called when user activates demo mode so the parent can re-query */
  onDemoEnabled?: () => void;
}

export function PaywallCta({ changeId: _changeId, onDemoEnabled }: PaywallCtaProps) {
  const { email, setEmail } = useEmail();
  const { enableDemo } = useDemo();
  const [loading, setLoading] = useState<"PAY_PER_REPORT" | "MONTHLY" | null>(
    null,
  );
  const [emailDraft, setEmailDraft] = useState("");
  const [showEmailInput, setShowEmailInput] = useState(false);

  async function checkout(plan: "PAY_PER_REPORT" | "MONTHLY") {
    if (!email) {
      setShowEmailInput(true);
      return;
    }
    setLoading(plan);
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
        alert(data.error ?? "Checkout failed. Try again.");
      }
    } catch {
      alert("Network error. Please try again.");
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900/60 p-6 text-center">
      <div className="mb-3 text-4xl">🔒</div>
      <h3 className="mb-2 text-lg font-semibold text-white">
        Full Report Locked
      </h3>
      <p className="mx-auto mb-6 max-w-sm text-sm text-slate-400">
        Get the AI impact summary, plain-English rationale, and full regulatory
        text.
      </p>

      {showEmailInput && !email && (
        <form
          className="mb-4 flex flex-col items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const val = emailDraft.trim();
            if (val.includes("@")) {
              setEmail(val);
              setShowEmailInput(false);
            }
          }}
        >
          <p className="text-xs text-slate-400">
            Enter your email to continue to checkout:
          </p>
          <div className="flex gap-2">
            <input
              autoFocus
              type="email"
              value={emailDraft}
              onChange={(e) => setEmailDraft(e.target.value)}
              placeholder="you@example.com"
              className="w-52 rounded border border-slate-600 bg-slate-800 px-3 py-1.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
            >
              Continue
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
        <button
          onClick={() => checkout("PAY_PER_REPORT")}
          disabled={!!loading}
          className="w-full rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-50 sm:w-auto"
        >
          {loading === "PAY_PER_REPORT"
            ? "Redirecting…"
            : "Buy This Report — $4.99"}
        </button>
        <button
          onClick={() => checkout("MONTHLY")}
          disabled={!!loading}
          className="w-full rounded-lg border border-slate-600 bg-slate-800 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-700 disabled:opacity-50 sm:w-auto"
        >
          {loading === "MONTHLY"
            ? "Redirecting…"
            : "Monthly Plan — $29/mo (unlimited)"}
        </button>
      </div>

      {/* Demo option */}
      <div className="mt-5 border-t border-slate-800 pt-4">
        <p className="mb-2 text-xs text-slate-500">
          Just exploring? Try a free demo to see a full report.
        </p>
        <button
          onClick={() => {
            enableDemo();
            onDemoEnabled?.();
          }}
          className="text-xs font-medium text-slate-400 underline underline-offset-2 hover:text-white transition-colors"
        >
          👁 Try Demo — view full report without payment
        </button>
      </div>
    </div>
  );
}
