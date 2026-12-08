import { NextResponse, type NextRequest } from "next/server";

import { requireInternSession } from "@/lib/intern-api-auth";
import { getAdminDb } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * /api/intern/kanban — the band task board.
 *
 * GET   list every task (ordered like the old client query)
 * POST  { action: "create" | "update" | "delete" | "archiveDone", ... }
 *
 * Replaces the browser-side Supabase client + allow-all RLS: every call needs
 * the signed intern session, and the service-role key never leaves the server.
 */

const TASK_FIELDS = [
  "title",
  "description",
  "state",
  "sort_order",
  "priority",
  "category",
  "assignee_name",
  "due_date",
  "completed_at",
  "project_id",
] as const;

function pickTask(body: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of TASK_FIELDS) {
    if (key in body) out[key] = body[key];
  }
  return out;
}

export async function GET(req: NextRequest) {
  const denied = requireInternSession(req);
  if (denied) return denied;

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: "Adatbázis nem elérhető." }, { status: 500 });

  const { data, error } = await db.from("tasks").select("*").order("sort_order", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ tasks: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const denied = requireInternSession(req);
  if (denied) return denied;

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: "Adatbázis nem elérhető." }, { status: 500 });

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Hibás kérés." }, { status: 400 });
  }

  const action = String(body.action ?? "");

  if (action === "create") {
    const row = pickTask(body);
    if (!row.title) return NextResponse.json({ error: "A cím kötelező." }, { status: 400 });
    const { data, error } = await db.from("tasks").insert(row).select("*").single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ task: data });
  }

  if (action === "update") {
    const id = String(body.id ?? "");
    if (!id) return NextResponse.json({ error: "Hiányzó azonosító." }, { status: 400 });
    const patch = pickTask(body);
    if (Object.keys(patch).length === 0) return NextResponse.json({ ok: true });
    const { data, error } = await db.from("tasks").update(patch).eq("id", id).select("*").single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ task: data });
  }

  if (action === "delete") {
    const id = String(body.id ?? "");
    if (!id) return NextResponse.json({ error: "Hiányzó azonosító." }, { status: 400 });
    const { error } = await db.from("tasks").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (action === "archiveDone") {
    const { error } = await db.from("tasks").update({ state: "archived" }).eq("state", "done");
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Ismeretlen művelet." }, { status: 400 });
}
