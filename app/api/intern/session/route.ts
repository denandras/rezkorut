import { NextResponse, type NextRequest } from "next/server";

import { INTERN_COOKIE, readInternSession } from "@/lib/intern-session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/intern/session — is the caller holding a valid signed session, and
 * with which role? Roles come from the token itself; the client uses them to
 * decide what to render, but every route re-checks on the server — a rendered
 * menu is not a permission.
 */
export async function GET(req: NextRequest) {
  const token = req.cookies.get(INTERN_COOKIE)?.value;
  const identity = readInternSession(token);
  // One line per check: tells us whether the cookie arrived at all when someone
  // reports "the password works but the page stays on the form".
  console.log(
    `[intern/session] cookie=${token ? "present" : "missing"} authed=${Boolean(identity)} role=${identity?.role ?? "-"} ua=${(req.headers.get("user-agent") || "").slice(0, 60)}`,
  );
  return NextResponse.json(
    {
      authed: Boolean(identity),
      role: identity?.role ?? null,
      email: identity?.email ?? null,
      personId: identity?.personId ?? null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
