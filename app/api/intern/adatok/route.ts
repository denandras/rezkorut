import { NextResponse, type NextRequest } from "next/server";

import { normalizeContractData } from "@/lib/contract-fields";
import { identityFromRequest } from "@/lib/intern-server-auth";
import { getAdminDb } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * /api/intern/adatok — contract data (name, tax id, bank account, address).
 *
 * GET  ?person=<uuid>  → { person, data, canEdit }
 * POST { person_id, data } → upsert one person's row
 *
 * Authorization is per row, not per route: a member may only touch the person
 * their session is linked to; an admin may touch anyone. The role comes from
 * the signed cookie, never from the request body.
 */

type PersonRow = { id: string; name: string };

function denied(status = 401, message = "Bejelentkezés szükséges.") {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(req: NextRequest) {
  const identity = identityFromRequest(req);
  if (!identity) return denied();

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: "Adatbázis nem elérhető." }, { status: 500 });

  const requested = new URL(req.url).searchParams.get("person") ?? "";
  const personId = identity.role === "admin" ? requested || identity.personId : identity.personId;
  if (!personId) return denied(403, "Nincs összekapcsolt személy a fiókodhoz.");

  const { data: person, error: personError } = await db
    .from("sched_people")
    .select("id, name")
    .eq("id", personId)
    .maybeSingle<PersonRow>();
  if (personError) return NextResponse.json({ error: personError.message }, { status: 500 });
  if (!person) return denied(404, "Ismeretlen személy.");

  const { data: row, error } = await db
    .from("intern_contract_data")
    .select("data, updated_at, updated_by")
    .eq("person_id", personId)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json(
    {
      person,
      data: (row?.data ?? {}) as Record<string, string>,
      updatedAt: row?.updated_at ?? null,
      updatedBy: row?.updated_by ?? null,
      canEdit: identity.role === "admin" || identity.personId === personId,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: NextRequest) {
  const identity = identityFromRequest(req);
  if (!identity) return denied();

  let body: { person_id?: unknown; data?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Hibás kérés." }, { status: 400 });
  }

  const personId = typeof body.person_id === "string" ? body.person_id : "";
  if (!personId) return NextResponse.json({ error: "Hiányzó személy." }, { status: 400 });

  // A member can only ever write their own row, whatever the body says.
  if (identity.role !== "admin" && personId !== identity.personId) {
    return denied(403, "Ehhez a személyhez nincs jogosultságod.");
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: "Adatbázis nem elérhető." }, { status: 500 });

  const data = normalizeContractData(body.data);
  const { error } = await db.from("intern_contract_data").upsert(
    {
      person_id: personId,
      data,
      updated_at: new Date().toISOString(),
      updated_by: identity.email ?? "intern-jelszó",
    },
    { onConflict: "person_id" },
  );
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
