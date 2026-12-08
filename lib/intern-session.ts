import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Intern session token — server-side signed, replaces the old literal `=1`
 * cookie that anyone could forge and the NEXT_PUBLIC password that shipped in
 * the client bundle.
 *
 * Shape: `<payloadB64url>.<hmacB64url>` where the payload is
 * `{ exp: <epoch seconds> }` and the HMAC key is INTERN_SESSION_SECRET
 * (server-only env var, NEVER NEXT_PUBLIC_*).
 */

export const INTERN_COOKIE = "rezkorut-intern-auth";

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

/** Mint a session token valid until the end of the current year. */
export function createInternSession(): { token: string; expires: Date } {
  const exp = yearEndEpochSeconds();
  const payload = Buffer.from(JSON.stringify({ exp }), "utf8").toString("base64url");
  return { token: `${payload}.${sign(payload)}`, expires: new Date(exp * 1000) };
}

/** Verify signature + expiry. Returns true only for a token this server minted. */
export function verifyInternSession(token: string | undefined | null): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, mac] = parts;

  let expected: string;
  try {
    expected = sign(payload);
  } catch {
    return false; // secret missing → fail closed
  }

  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { exp?: unknown };
    return typeof data.exp === "number" && data.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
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
