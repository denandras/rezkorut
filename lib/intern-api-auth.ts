import type { NextRequest } from "next/server";

import { NextResponse } from "next/server";

import { INTERN_COOKIE, verifyInternSession } from "@/lib/intern-session";

/**
 * Guard for the intern LIST endpoints (kottak/kepek/media list).
 *
 * These routes return S3 keys plus short-lived access tokens, so they must
 * never answer an unauthenticated caller. They used to rely only on the
 * client page's gate, which meant `curl -H 'Cookie: rezkorut-intern-auth=1'`
 * — or no cookie at all once someone guessed the URL — returned the library
 * listing.
 *
 * Returns null when the caller holds a valid signed session, otherwise the
 * 401 response to return.
 */
export function requireInternSession(req: Request): NextResponse | null {
  const token = (req as NextRequest).cookies?.get(INTERN_COOKIE)?.value
    ?? cookieFromHeader(req.headers.get("cookie"));
  if (verifyInternSession(token)) return null;
  return NextResponse.json(
    { error: "Bejelentkezés szükséges." },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}

function cookieFromHeader(header: string | null): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === INTERN_COOKIE) return rest.join("=");
  }
  return undefined;
}
