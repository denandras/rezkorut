"use client";

import { useEffect, useState } from "react";

import { login } from "@/lib/intern-auth";
import { InternTitle } from "@/components/intern-title";

/**
 * Client password gate for the client-rendered intern pages (kanban, kottak,
 * kepek, media, probarend).
 *
 * The password is only ever sent to POST /api/intern/login, which checks it
 * against the server-only INTERN_PASSWORD and sets a signed HttpOnly cookie.
 * Nothing in this file (or the bundle) can validate the password itself.
 */
export default function InternGate({ onSuccess }: { onSuccess?: () => void }) {
  const [input, setInput] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cookieBlocked, setCookieBlocked] = useState(false);

  // If we just logged in and the gate is on screen again, the browser dropped
  // the cookie. Say so instead of silently re-showing the form.
  useEffect(() => {
    try {
      if (sessionStorage.getItem("intern-just-logged-in") === "1") {
        sessionStorage.removeItem("intern-just-logged-in");
        setCookieBlocked(true);
      }
    } catch {
      /* private mode without storage: nothing to report */
    }
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(false);
    const ok = await login(input);
    if (ok) {
      try {
        sessionStorage.setItem("intern-just-logged-in", "1");
      } catch {
        /* ignore */
      }
      onSuccess?.();
      // Hard navigation, not router.refresh(): the cookie is already set, so a
      // full page load re-runs every check from scratch. Relying on client
      // state + refresh left members staring at the form with a valid session.
      window.location.replace(window.location.href);
      return;
    }
    setBusy(false);
    setError(true);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background-dark px-6">
      <div className="w-full max-w-xs">
        <InternTitle />
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <input
            type="password"
            placeholder="Jelszó"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setError(false);
            }}
            className="rounded-lg border border-neutral-border bg-neutral-dark px-4 py-3 text-base text-neutral-100 placeholder:text-neutral-500 outline-none focus:border-primary"
          />
          {error && <p className="text-xs text-red-400">Helytelen jelszó.</p>}
          {cookieBlocked && !error && (
            <p className="text-xs text-amber-400">
              A jelszó jó volt, de a böngésző nem mentette el a bejelentkezést.
              Engedélyezd a sütiket (és ne privát módban nyisd meg), utána újra.
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-neutral-900 transition-opacity hover:opacity-80 disabled:opacity-60"
          >
            {busy ? "Belépés…" : "Belépés"}
          </button>
        </form>
      </div>
    </div>
  );
}
