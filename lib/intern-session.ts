import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Intern session token — server-side signed, replaces the old literal `=1`
 * cookie that anyone could forge and the NEXT_PUBLIC password that shipped in
 * the client bundle.
 *
 * Shape: `<payloadB64url>.<hmacB64url>` where the payload is
 * `{ v, exp, email?, role?, pid? }` and the HMAC key is INTERN_SESSION_SECRET
 * (server-only env var, NEVER NEXT_PUBLIC_*).
 *
 * Two kinds of session mint the same cookie:
 *   - the shared intern password → no identity, full access (as before)
 *   - Google sign-in             → v2 payload with the verified email, the
 *                                  role from `intern_users`, and the linked
 *                                  Próbarend person id
 * A token without `v` is a pre-role token and keeps today's behaviour
 * (role "admin", email null), so cutting over never logs anyone out.
 */

export const INTERN_COOKIE = "rezkorut-intern-auth";

export type InternRole = "admin" | "member";

export interface InternIdentity {
  email: string | null;
  role: InternRole;
  personId: string | null;
  /** True for the shared-password session and for pre-role cookies. */
  legacy: boolean;
}

export interface InternSessionInput {
  email?: string | null;
  role?: InternRole;
  personId?: string | null;
}

/** End of the current calendar year, 23:59:59 UTC — the annual reset. */
export function yearEndEpochSeconds(now = Date.now()): number {
  const year = new Date(now).getUTCFullYear();
  return Math.floor(Date.UTC(year, 11, 31, 23, 59, 59) / 1000);
}

function getSecret(): string {
  const secret = process.env.INTERN_SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("INTERN_SESSION_SECRET is not configured");
  }
  return secret;
}

function sign(payload: string): string {
  return createHmac("sha256", getSecret()).update(payload).digest("base64url");
}

/**
 * Mint a session token valid until the end of the current year. Called with no
 * argument it produces exactly the old password-login token (no identity).
 */
export function createInternSession(user?: InternSessionInput): { token: string; expires: Date } {
  const exp = yearEndEpochSeconds();
  const body: Record<string, unknown> = { exp };
  if (user) {
    body.v = 2;
    body.email = user.email ? user.email.toLowerCase() : null;
    body.role = user.role ?? "member";
    body.pid = user.personId ?? null;
  }
  const payload = Buffer.from(JSON.stringify(body), "utf8").toString("base64url");
  return { token: `${payload}.${sign(payload)}`, expires: new Date(exp * 1000) };
}

/** Verify signature + expiry. Returns true only for a token this server minted. */
export function verifyInternSession(token: string | undefined | null): boolean {
  return readInternSession(token) !== null;
}

/**
 * Verify the token and return the identity it carries. Pre-role tokens (and
 * the password session) come back as `{ role: "admin", legacy: true }` — the
 * access they had before roles existed.
 */
export function readInternSession(token: string | undefined | null): InternIdentity | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, mac] = parts;

  let expected: string;
  try {
    expected = sign(payload);
  } catch {
    return null; // secret missing → fail closed
  }

  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      v?: unknown;
      exp?: unknown;
      email?: unknown;
      role?: unknown;
      pid?: unknown;
    };
    if (typeof data.exp !== "number" || data.exp <= Math.floor(Date.now() / 1000)) return null;

    return {
      email: typeof data.email === "string" && data.email.includes("@") ? data.email.toLowerCase() : null,
      role: data.role === "member" ? "member" : "admin",
      personId: typeof data.pid === "string" && data.pid ? data.pid : null,
      legacy: typeof data.v !== "number",
    };
  } catch {
    return null;
  }
}

/** Constant-time password check against the server-only INTERN_PASSWORD. */
export function checkInternPassword(input: string): boolean {
  const expected = process.env.INTERN_PASSWORD;
  if (!expected) return false;
  const a = Buffer.from(input, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) {
    // Compare anyway to keep timing flat, then fail.
    timingSafeEqual(b, b);
    return false;
  }
  return timingSafeEqual(a, b);
}

/** Cookie attributes shared by the login and logout responses. */
export function sessionCookieOptions(expires: Date) {
  return {
    httpOnly: true as const,
    secure: process.env.NODE_ENV !== "development",
    sameSite: "lax" as const,
    path: "/",
    expires,
  };
}
