import { NextResponse, type NextRequest } from "next/server";

import { INTERN_COOKIE, createInternSession, sessionCookieOptions } from "@/lib/intern-session";
import { lookupInternUser, resolveSupabaseToken } from "@/lib/intern-server-auth";
import { getAdminDb } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/intern/auth/google — exchange a Supabase access token (obtained by
 * the browser after Google sign-in) for the intern session cookie.
 *
 * The token is verified against the project's auth server, the email must be
 * in `intern_users`, and only then does the server mint the same signed cookie
 * the password login uses — now carrying the role and the linked person id.
 * A Google account that is not on the list gets 403 and no cookie.
 */
export async function POST(req: NextRequest) {
  let accessToken = "";
  try {
    const body = (await req.json()) as { access_token?: unknown };
    accessToken = typeof body.access_token === "string" ? body.access_token : "";
  } catch {
    return NextResponse.json({ error: "Hibás kérés." }, { status: 400 });
  }
  if (!accessToken) {
    return NextResponse.json({ error: "Hiányzó token." }, { status: 400 });
  }

  const supaUser = await resolveSupabaseToken(accessToken);
  if (!supaUser || !supaUser.emailVerified) {
    return NextResponse.json({ error: "A Google-belépés nem ellenőrizhető." }, { status: 401 });
  }

  const user = await lookupInternUser(supaUser.email);
  if (!user) {
    console.log(`[intern/auth/google] denied email=${supaUser.email}`);
    return NextResponse.json(
      { error: "Ez az e-mail cím nincs engedélyezve az intern felületen." },
      { status: 403 },
    );
  }

  const { token, expires } = createInternSession({
    email: user.email,
    role: user.role,
    personId: user.person_id,
  });

  const db = getAdminDb();
  if (db) {
    const { error } = await db
      .from("intern_users")
      .update({ last_login_at: new Date().toISOString() })
      .eq("email", user.email);
    if (error) console.error("[intern/auth/google] last_login_at failed:", error.message);
  }

  console.log(`[intern/auth/google] ok email=${user.email} role=${user.role}`);
  const res = NextResponse.json({ ok: true, role: user.role, email: user.email, personId: user.person_id });
  res.cookies.set(INTERN_COOKIE, token, sessionCookieOptions(expires));
  return res;
}
