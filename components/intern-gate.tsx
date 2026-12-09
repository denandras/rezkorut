"use client";

import { InternTitle } from "@/components/intern-title";

/**
 * Intern sign-in gate.
 *
 * Google only (owner decision, 2026-12-09): the browser goes to the Supabase
 * authorize endpoint, comes back to /intern/auth/callback with a token in the
 * URL hash, and that page posts it to /api/intern/auth/google. The token is
 * verified server-side against Supabase and the email must exist in
 * `intern_users`; the client secret never touches this app.
 *
 * The shared-password session (POST /api/intern/login) still exists on the
 * server as a break-glass route — no UI, no link. Delete it once Google
 * sign-in is confirmed working on production.
 */
export default function InternGate({
  onSuccess,
  nextPath,
}: {
  onSuccess?: () => void;
  nextPath?: string;
}) {
  void onSuccess;

  function startGoogle() {
    const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!base || !anon) return;
    const here = window.location.pathname;
    const next = nextPath ?? (here.startsWith("/intern") ? here : "/intern");
    const redirectTo = `${window.location.origin}/intern/auth/callback?next=${encodeURIComponent(next)}`;
    window.location.href = `${base.replace(/\/$/, "")}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}&apikey=${encodeURIComponent(anon)}`;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background-dark px-6">
      <div className="w-full max-w-xs">
        <InternTitle />
        <button
          type="button"
          onClick={startGoogle}
          className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-neutral-900 transition-opacity hover:opacity-80"
        >
          Belépés Google-fiókkal
        </button>
        <p className="mt-4 text-center text-xs text-neutral-500">
          Csak engedélyezett e-mail címmel működik. Ha nem enged be, szólj Dénesnek.
        </p>
      </div>
    </div>
  );
}
