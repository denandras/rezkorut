import { NextResponse, type NextRequest } from "next/server";

import { requireInternSession } from "@/lib/intern-api-auth";
import { getAdminDb } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * /api/intern/beosztas — the rehearsal-availability board (sched_*).
 *
 * GET  ?table=people|marks|slots|locks
 * POST { action, ... }
 *
 * These tables used to be read and written straight from the browser with the
 * anon key and allow-all RLS: the band's availability was public and anyone
 * holding the key could rewrite it. Now every call needs the signed intern
 * session and the service-role key stays on the server.
 */

type Body = Record<string, unknown>;

function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function GET(req: NextRequest) {
  const denied = requireInternSession(req);
  if (denied) return denied;

  const db = getAdminDb();
  if (!db) return bad("Adatbázis nem elérhető.", 500);

  const table = new URL(req.url).searchParams.get("table") ?? "";

  if (table === "people") {
    const { data, error } = await db.from("sched_people").select("*").order("sort_order", { ascending: true });
    return error ? bad(error.message, 500) : NextResponse.json({ rows: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
  }
  if (table === "marks") {
    const { data, error } = await db.from("sched_marks").select("*");
    return error ? bad(error.message, 500) : NextResponse.json({ rows: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
  }
  if (table === "slots") {
    const { data, error } = await db
      .from("sched_slots")
      .select("slot,start_time,end_time")
      .order("slot", { ascending: true });
    return error ? bad(error.message, 500) : NextResponse.json({ rows: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
  }
  if (table === "locks") {
    const { data, error } = await db.from("sched_locks").select("*");
    return error ? bad(error.message, 500) : NextResponse.json({ rows: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
  }

  return bad("Ismeretlen tábla.");
}

export async function POST(req: NextRequest) {
  const denied = requireInternSession(req);
  if (denied) return denied;

  const db = getAdminDb();
  if (!db) return bad("Adatbázis nem elérhető.", 500);

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return bad("Hibás kérés.");
  }

  const action = String(body.action ?? "");

  switch (action) {
    /* ---------- marks (availability cells) ---------- */
    case "upsertMark": {
      const { error } = await db.from("sched_marks").upsert(
        {
          person_id: String(body.person_id ?? ""),
          day: String(body.day ?? ""),
          slot: Number(body.slot ?? 0),
          state: body.state as string | null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "person_id,day,slot" },
      );
      return error ? bad(error.message, 500) : NextResponse.json({ ok: true });
    }
    case "upsertMarks": {
      const rows = Array.isArray(body.rows) ? (body.rows as Record<string, unknown>[]) : [];
      if (rows.length === 0) return NextResponse.json({ ok: true });
      const now = new Date().toISOString();
      const { error } = await db
        .from("sched_marks")
        .upsert(
          rows.map((r) => ({
            person_id: String(r.person_id ?? ""),
            day: String(r.day ?? ""),
            slot: Number(r.slot ?? 0),
            state: (r.state ?? null) as string | null,
            updated_at: now,
          })),
          { onConflict: "person_id,day,slot" },
        );
      return error ? bad(error.message, 500) : NextResponse.json({ ok: true });
    }
    case "deleteMark": {
      const { error } = await db
        .from("sched_marks")
        .delete()
        .eq("person_id", String(body.person_id ?? ""))
        .eq("day", String(body.day ?? ""))
        .eq("slot", Number(body.slot ?? 0));
      return error ? bad(error.message, 500) : NextResponse.json({ ok: true });
    }
    case "clearMarks": {
      const people = Array.isArray(body.people) ? (body.people as string[]) : [];
      const days = Array.isArray(body.days) ? (body.days as string[]) : [];
      let removed = 0;
      for (const day of days) {
        const { data, error } = await db.from("sched_marks").delete().in("person_id", people).eq("day", day).select("id");
        if (error) return bad(error.message, 500);
        removed += (data ?? []).length;
      }
      return NextResponse.json({ removed });
    }
    case "audit": {
      const { error } = await db.from("sched_audit").insert({
        action: String(body.audit_action ?? "unknown"),
        detail: body.detail ?? null,
      });
      return error ? bad(error.message, 500) : NextResponse.json({ ok: true });
    }

    /* ---------- people ---------- */
    case "addPerson": {
      const { data, error } = await db
        .from("sched_people")
        .insert({ name: String(body.name ?? ""), sort_order: Number(body.sort_order ?? 0), visible: true })
        .select()
        .single();
      return error ? bad(error.message, 500) : NextResponse.json({ row: data });
    }
    case "deletePerson": {
      const { error } = await db.from("sched_people").delete().eq("id", String(body.id ?? ""));
      return error ? bad(error.message, 500) : NextResponse.json({ ok: true });
    }
    case "updatePerson": {
      const patch: Record<string, unknown> = {};
      if ("visible" in body) patch.visible = Boolean(body.visible);
      if ("name" in body) patch.name = String(body.name ?? "");
      if (Object.keys(patch).length === 0) return NextResponse.json({ ok: true });
      const { error } = await db.from("sched_people").update(patch).eq("id", String(body.id ?? ""));
      return error ? bad(error.message, 500) : NextResponse.json({ ok: true });
    }

    /* ---------- slots (rehearsal time windows) ---------- */
    case "upsertSlot": {
      const { error } = await db.from("sched_slots").upsert(
        {
          slot: Number(body.slot ?? 0),
          start_time: String(body.start_time ?? ""),
          end_time: String(body.end_time ?? ""),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "slot" },
      );
      return error ? bad(error.message, 500) : NextResponse.json({ ok: true });
    }

    /* ---------- locks (soft row lock while editing) ---------- */
    case "upsertLock": {
      const { error } = await db
        .from("sched_locks")
        .upsert(
          { key: String(body.key ?? ""), holder: String(body.holder ?? ""), expires_at: String(body.expires_at ?? "") },
          { onConflict: "key" },
        );
      return error ? bad(error.message, 500) : NextResponse.json({ ok: true });
    }
    case "deleteLock": {
      const q = db.from("sched_locks").delete().eq("key", String(body.key ?? ""));
      const { error } = body.holder ? await q.eq("holder", String(body.holder)) : await q;
      return error ? bad(error.message, 500) : NextResponse.json({ ok: true });
    }
    case "sweepLocks": {
      const { error } = await db.from("sched_locks").delete().lt("expires_at", new Date().toISOString());
      return error ? bad(error.message, 500) : NextResponse.json({ ok: true });
    }
  }

  return bad("Ismeretlen művelet.");
}
