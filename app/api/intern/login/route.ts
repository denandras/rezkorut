import { NextResponse, type NextRequest } from "next/server";

import {
  INTERN_COOKIE,
  checkInternPassword,
  createInternSession,
  sessionCookieOptions,
} from "@/lib/intern-session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/intern/login — exchange the intern password for a signed,
 * HttpOnly session cookie. The password lives in the server-only
 * INTERN_PASSWORD env var; it never reaches the browser bundle.
 *
 * Rate limited per IP: 10 attempts / 10 minutes, in-memory (per serverless
 * instance — enough to stop casual brute force on a band page).
 */

const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 10;
const attempts = new Map<string, number[]>();

function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const hits = (attempts.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  hits.push(now);
  attempts.set(ip, hits);
  if (attempts.size > 5000) attempts.clear(); // crude memory guard
  return hits.length > MAX_ATTEMPTS;
}

export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  if (rateLimited(ip)) {
    return NextResponse.json(
      { error: "Túl sok próbálkozás. Próbáld újra később." },
      { status: 429 },
    );
  }

  let password = "";
  try {
    const body = (await req.json()) as { password?: unknown };
    password = typeof body.password === "string" ? body.password : "";
  } catch {
    return NextResponse.json({ error: "Hibás kérés." }, { status: 400 });
  }

  if (!checkInternPassword(password)) {
    console.log(`[intern/login] wrong password ip=${ip} ua=${(req.headers.get("user-agent") || "").slice(0, 60)}`);
    return NextResponse.json({ error: "Helytelen jelszó." }, { status: 401 });
  }
  console.log(`[intern/login] ok ip=${ip} ua=${(req.headers.get("user-agent") || "").slice(0, 60)}`);

  const { token, expires } = createInternSession();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(INTERN_COOKIE, token, sessionCookieOptions(expires));
  return res;
}
