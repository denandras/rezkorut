"use client";

import { useEffect, useState } from "react";

/**
 * /intern/auth/callback — the landing page Google/Supabase returns to.
 *
 * Supabase hands the access token back in the URL hash (never a query string,
 * so it is not written to any server log). This page posts it to
 * /api/intern/auth/google, which verifies it with Supabase, checks the email
 * against `intern_users`, and only then sets the signed intern cookie.
 */
export default function InternAuthCallbackPage() {
  const [state, setState] = useState<"working" | "denied" | "failed">("working");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const rawHash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "";
    const hash = new URLSearchParams(rawHash);
    const query = new URLSearchParams(window.location.search);
    const next = query.get("next") || "/intern";

    const err = hash.get("error_description") || query.get("error_description") || hash.get("error") || "";
    if (err) {
      setMessage(err);
      setState("failed");
      return;
    }

    const accessToken = hash.get("access_token");
    if (!accessToken) {
      setMessage("Nem érkezett belépési token.");
      setState("failed");
      return;
    }

    // Remove the token from the address bar before anything else can read it.
    window.history.replaceState(null, "", window.location.pathname + window.location.search);

    void (async () => {
      try {
        const res = await fetch("/api/intern/auth/google", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ access_token: accessToken }),
          credentials: "same-origin",
        });
        if (res.ok) {
          window.location.replace(next.startsWith("/intern") ? next : "/intern");
          return;
        }
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setMessage(data.error || "A belépés nem sikerült.");
        setState(res.status === 403 ? "denied" : "failed");
      } catch {
        setMessage("Hálózati hiba a belépés közben.");
        setState("failed");
      }
    })();
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background-dark px-6">
      <div className="w-full max-w-sm text-center">
        {state === "working" && <p className="text-sm text-neutral-300">Belépés…</p>}
        {state !== "working" && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-neutral-200">{message}</p>
            <p className="text-xs text-neutral-500">
              {state === "denied"
                ? "Ha ez tévedés, szólj Dénesnek, hogy vegyen fel az engedélyezett címek közé."
                : "Próbáld újra, vagy lépj be a közös jelszóval."}
            </p>
            <a
              href="/intern"
              className="rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-neutral-900 transition-opacity hover:opacity-80"
            >
              Vissza az intern oldalra
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
