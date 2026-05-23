"use client";

/**
 * useDemo — manages the demo-mode flag.
 *
 * Demo mode gives full report access without payment so judges / visitors can
 * explore the product. It is purely client-side trust (no signed token) which
 * is fine for a hackathon demo.
 *
 * Activation:
 *   1. Visit any page with ?demo=true — the hook auto-enables and strips the
 *      query param so the URL stays clean.
 *   2. Click "Try Demo" in <PaywallCta /> — calls enableDemo() directly.
 *
 * The flag is persisted in localStorage under the key below so it survives
 * navigation between pages without re-reading the URL.
 */

import { useEffect, useState } from "react";

const STORAGE_KEY = "regulatory-monitor:demo";

export interface UseDemoReturn {
  /** true once the hook has read from localStorage (avoids SSR flash) */
  loaded: boolean;
  /** whether demo mode is currently active */
  demo: boolean;
  enableDemo: () => void;
  disableDemo: () => void;
}

export function useDemo(): UseDemoReturn {
  const [demo, setDemo] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    // 1. Check ?demo=true in the URL
    const params = new URLSearchParams(window.location.search);
    if (params.get("demo") === "true") {
      localStorage.setItem(STORAGE_KEY, "true");
      // Strip the query param so the URL stays clean
      const clean = window.location.pathname;
      window.history.replaceState({}, "", clean);
    }

    // 2. Read persisted flag
    setDemo(localStorage.getItem(STORAGE_KEY) === "true");
    setLoaded(true);
  }, []);

  function enableDemo() {
    localStorage.setItem(STORAGE_KEY, "true");
    setDemo(true);
  }

  function disableDemo() {
    localStorage.removeItem(STORAGE_KEY);
    setDemo(false);
  }

  return { loaded, demo, enableDemo, disableDemo };
}
