"use client";

/**
 * Client-side intern auth helpers.
 *
 * The session cookie is HttpOnly and signed server-side (lib/intern-session.ts),
 * so the browser can neither read nor forge it. This module therefore only:
 *   - offers `login(password)` → POST /api/intern/login (the server checks it)
 *   - validates the real session against /api/intern/session
 *
 * There is NO password constant in the bundle any more — never reintroduce
 * NEXT_PUBLIC_INTERN_PASSWORD.
 */

import { useCallback, useEffect, useState } from "react";

export function getInternAuth(): boolean {
  if (typeof window === "undefined") return false;
  return window.sessionStorage?.getItem("intern-session") === "1";
}

export async function login(password: string): Promise<boolean> {
  try {
    const res = await fetch("/api/intern/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
      credentials: "same-origin",
    });
    if (!res.ok) return false;
    window.sessionStorage?.setItem("intern-session", "1");
    return true;
  } catch {
    return false;
  }
}

/** Clear the HttpOnly cookie server-side and the local hint. */
export async function logout(): Promise<void> {
  try {
    await fetch("/api/intern/logout", { method: "POST", credentials: "same-origin" });
  } catch {
    /* offline: still drop the local hint */
  }
  window.sessionStorage?.removeItem("intern-session");
}

/**
 * Hook for client pages: `authed === null` while the session is being checked,
 * then a boolean. `refresh()` re-checks (call after a successful login).
 */
export function useInternAuth() {
  const [authed, setAuthed] = useState<boolean | null>(null);

  const check = useCallback(async () => {
    try {
      const res = await fetch("/api/intern/session", {
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = (await res.json()) as { authed?: boolean };
      const ok = res.ok && data.authed === true;
      if (ok) window.sessionStorage?.setItem("intern-session", "1");
      else window.sessionStorage?.removeItem("intern-session");
      setAuthed(ok);
    } catch {
      setAuthed(false);
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  return { authed, refresh: check, login, logout };
}
