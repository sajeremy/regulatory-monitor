"use client";

import { useState, useEffect } from "react";

const STORAGE_KEY = "rm:email";

/**
 * Hook for reading/writing the user's email from localStorage.
 * Email is the only "auth" layer — no session, no cookies.
 * `loaded` is false until the effect has run (prevents SSR mismatch).
 */
export function useEmail() {
  const [email, setEmailState] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setEmailState(localStorage.getItem(STORAGE_KEY));
    setLoaded(true);
  }, []);

  const setEmail = (value: string | null) => {
    if (value) {
      localStorage.setItem(STORAGE_KEY, value);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
    setEmailState(value);
  };

  return { email, setEmail, loaded };
}
