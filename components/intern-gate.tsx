"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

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
  const router = useRouter();
  const [input, setInput] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(false);
    const ok = await login(input);
    setBusy(false);
    if (ok) {
      if (onSuccess) {
        // Pages hold `authed` in client state: without this the form stays on
        // screen even though the cookie is valid (router.refresh only re-renders
        // server components, so it cannot flip that state).
        onSuccess();
      } else {
        // Fallback for a page that forgot to pass onSuccess: the cookie is
        // already set, so a reload lands straight inside.
        window.location.reload();
        return;
      }
      router.refresh();
    } else {
      setError(true);
    }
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
