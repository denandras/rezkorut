import { NextResponse, type NextRequest } from "next/server";

import { INTERN_COOKIE, verifyInternSession } from "@/lib/intern-session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET /api/intern/session — is the caller holding a valid signed session? */
export async function GET(req: NextRequest) {
  const token = req.cookies.get(INTERN_COOKIE)?.value;
  return NextResponse.json({ authed: verifyInternSession(token) });
}
