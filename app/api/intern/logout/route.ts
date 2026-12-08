import { NextResponse, type NextRequest } from "next/server";

import { INTERN_COOKIE } from "@/lib/intern-session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** POST /api/intern/logout — drop the intern session cookie. */
export async function POST(_req: NextRequest) {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(INTERN_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV !== "development",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
