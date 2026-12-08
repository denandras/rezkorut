import { cookies, headers } from "next/headers";

import { INTERN_COOKIE, verifyInternSession } from "@/lib/intern-session";

/**
 * Server-side helpers for the intern pages that render data into the HTML
 * (/intern, /intern/koncertek). The pages stay cookie-gated exactly like the
 * older client pages — but the cookie is now an HMAC-signed session token
 * (lib/intern-session.ts), verified here, not a forgeable `=1` literal.
 */

/** True when the incoming request carries a valid signed intern session. */
export async function hasInternCookie(): Promise<boolean> {
  return verifyInternSession((await cookies()).get(INTERN_COOKIE)?.value);
}

/**
 * Fetches an /api/intern/* route of this app during server rendering,
 * forwarding the incoming request's cookies — so every dashboard read goes
 * through the card 02 API, the same endpoint the client refreshes use.
 *
 * Returns null when the intern cookie is missing, the origin cannot be
 * derived, the route answers non-200, or the body is not JSON. Callers render
 * their unauthenticated or empty state for null.
 */
export async function fetchInternApi<T>(path: string): Promise<T | null> {
  const h = await headers();
  const cookie = h.get("cookie") ?? "";
  if (!(await hasInternCookie())) {
    return null;
  }
  const host = h.get("host");
  if (!host) return null;
  const proto =
    h.get("x-forwarded-proto") ??
    (/^(localhost|127\.0\.0\.1|\[)/.test(host) ? "http" : "https");
  try {
    const res = await fetch(`${proto}://${host}${path}`, {
      headers: { cookie },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch (err) {
    console.error(`[intern-ssr] ${path} fetch failed:`, err);
    return null;
  }
}
