"use client";

import Link from "next/link";
import { useState } from "react";
import { useEmail } from "./use-email";

export function Nav() {
  const { email, setEmail, loaded } = useEmail();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  return (
    <header className="sticky top-0 z-10 border-b border-slate-800 bg-slate-950/90 backdrop-blur-sm">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
        {/* Logo */}
        <Link href="/" className="shrink-0 text-base font-bold text-blue-400 hover:text-blue-300">
          📋 Reg Monitor
        </Link>

        {/* Right side: email + account */}
        <div className="flex items-center gap-3 text-sm">
          {!loaded ? null : editing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const val = draft.trim();
                if (val.includes("@")) {
                  setEmail(val);
                  setEditing(false);
                }
              }}
              className="flex items-center gap-2"
            >
              <input
                autoFocus
                type="email"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="you@example.com"
                className="w-52 rounded border border-slate-700 bg-slate-800 px-3 py-1 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="text-xs text-slate-500 hover:text-white"
              >
                ✕
              </button>
            </form>
          ) : email ? (
            <>
              <span className="hidden text-xs text-slate-500 sm:block">{email}</span>
              <Link
                href="/account"
                className="rounded bg-slate-800 px-3 py-1 text-xs font-medium text-slate-300 hover:bg-slate-700"
              >
                Account
              </Link>
              <button
                onClick={() => {
                  setDraft(email);
                  setEditing(true);
                }}
                className="text-xs text-slate-600 hover:text-slate-400"
              >
                change
              </button>
            </>
          ) : (
            <button
              onClick={() => {
                setDraft("");
                setEditing(true);
              }}
              className="rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
            >
              Sign in with email →
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
