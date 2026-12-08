import { NextResponse, type NextRequest } from "next/server";

import { INTERN_COOKIE, verifyInternSession } from "@/lib/intern-session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET /api/intern/session — is the caller holding a valid signed session? */
export async function GET(req: NextRequest) {
  const token = req.cookies.get(INTERN_COOKIE)?.value;
  const authed = verifyInternSession(token);
  // One line per check: tells us whether the cookie arrived at all when someone
  // reports "the password works but the page stays on the form".
  console.log(`[intern/session] cookie=${token ? "present" : "missing"} authed=${authed} ua=${(req.headers.get("user-agent") || "").slice(0, 60)}`);
  return NextResponse.json({ authed }, { headers: { "Cache-Control": "no-store" } });
}
