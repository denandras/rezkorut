import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

import { INTERN_COOKIE, readInternSession, type InternIdentity } from "@/lib/intern-session";
import { getAdminDb } from "@/lib/supabase-admin";

/**
 * Server-side identity helpers (roles + the Google allowlist).
 *
 * Not to be confused with lib/intern-auth.ts, which is the CLIENT helper
 * ("use client") for the password form. Importing that module from a server
 * file drags React hooks into the route bundle.
 *
 * The allowlist is the `intern_users` table (email → role + Próbarend person),
 * not a hard-coded array: adding Matyi or a new member is one row, not a
 * deploy. RLS on, no anon policy, service-role only.
 */

export interface InternUserRow {
  email: string;
  role: "admin" | "member";
  person_id: string | null;
  display_name: string | null;
  active: boolean;
}

/** The signed-in identity of the current server-rendered request, or null. */
export async function getInternIdentity(): Promise<InternIdentity | null> {
  return readInternSession((await cookies()).get(INTERN_COOKIE)?.value);
}

/** Identity from a route-handler request (plain Request or NextRequest). */
export function identityFromRequest(req: Request): InternIdentity | null {
  const nextReq = req as NextRequest;
  const fromCookies =
    typeof nextReq.cookies?.get === "function" ? nextReq.cookies.get(INTERN_COOKIE)?.value : undefined;
  return readInternSession(fromCookies ?? cookieFromHeader(req.headers.get("cookie")));
}

function cookieFromHeader(header: string | null): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === INTERN_COOKIE) return rest.join("=");
  }
  return undefined;
}

/**
 * Look up an allowed user by email. Inactive rows count as absent, so revoking
 * access is `update intern_users set active = false where email = …`.
 */
export async function lookupInternUser(email: string): Promise<InternUserRow | null> {
  const db = getAdminDb();
  if (!db) throw new Error("Supabase service role is not configured");
  const normalized = email.trim().toLowerCase();
  const { data, error } = await db
    .from("intern_users")
    .select("email, role, person_id, display_name, active")
    .eq("email", normalized)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || data.active === false) return null;
  return data as InternUserRow;
}

export interface SupabaseUser {
  id: string;
  email: string;
  provider: string;
  emailVerified: boolean;
}

/**
 * Validate a Supabase-issued access token and return the verified email.
 * This is the only thing that makes a Google login trustworthy: the token is
 * checked against the project's auth server, never decoded locally.
 */
export async function resolveSupabaseToken(accessToken: string): Promise<SupabaseUser | null> {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  if (!url || !anon || !accessToken) return null;

  const res = await fetch(`${url}/auth/v1/user`, {
    headers: { Authorization: `Bearer ${accessToken}`, apikey: anon },
    cache: "no-store",
  });
  if (!res.ok) return null;

  const user = (await res.json()) as {
    id?: string;
    email?: string;
    email_confirmed_at?: string | null;
    app_metadata?: { provider?: string; providers?: string[] };
  };
  if (!user.id || !user.email) return null;

  const provider = user.app_metadata?.provider ?? "";
  // Google verifies the address itself; any other provider must have confirmed it.
  const emailVerified = provider === "google" || Boolean(user.email_confirmed_at);
  return { id: user.id, email: user.email.toLowerCase(), provider, emailVerified };
}
