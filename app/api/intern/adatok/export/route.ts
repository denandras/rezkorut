import { NextResponse, type NextRequest } from "next/server";

import { CONTRACT_FIELDS, missingContractFields } from "@/lib/contract-fields";
import { identityFromRequest } from "@/lib/intern-server-auth";
import { getAdminDb } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/intern/adatok/export — every person's contract data as CSV.
 *
 * Admin only: this is the file that goes into contract packs, so it carries
 * tax ids and bank account numbers. Semicolon separator + UTF-8 BOM so it
 * opens correctly in Hungarian Excel; one row per person, missing required
 * fields flagged in the last column rather than silently blank.
 */

function csvCell(value: string): string {
  const clean = value.replace(/\r?\n/g, " ").trim();
  return /[;"\n]/.test(clean) ? `"${clean.replace(/"/g, '""')}"` : clean;
}

export async function GET(req: NextRequest) {
  const identity = identityFromRequest(req);
  if (!identity) return NextResponse.json({ error: "Bejelentkezés szükséges." }, { status: 401 });
  if (identity.role !== "admin") {
    return NextResponse.json({ error: "Ehhez admin jogosultság kell." }, { status: 403 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: "Adatbázis nem elérhető." }, { status: 500 });

  const [{ data: people, error: peopleError }, { data: rows, error: rowsError }] = await Promise.all([
    db.from("sched_people").select("id, name, sort_order").order("sort_order", { ascending: true }),
    db.from("intern_contract_data").select("person_id, data, updated_at, updated_by"),
  ]);
  if (peopleError || rowsError) {
    return NextResponse.json({ error: peopleError?.message || rowsError?.message }, { status: 500 });
  }

  const byPerson = new Map<string, { data: Record<string, string>; updatedAt: string | null }>();
  for (const row of rows ?? []) {
    byPerson.set(row.person_id as string, {
      data: (row.data ?? {}) as Record<string, string>,
      updatedAt: (row.updated_at as string) ?? null,
    });
  }

  const header = [
    "Név",
    ...CONTRACT_FIELDS.map((f) => f.label),
    "Hiányzó mezők",
    "Utolsó módosítás",
  ];

  const lines = [header.map(csvCell).join(";")];
  for (const person of people ?? []) {
    const entry = byPerson.get(person.id as string);
    const data = entry?.data ?? {};
    const missing = missingContractFields(data);
    lines.push(
      [
        person.name as string,
        ...CONTRACT_FIELDS.map((f) => data[f.key] ?? ""),
        missing.length ? `${missing.length} mező` : "teljes",
        entry?.updatedAt ? new Date(entry.updatedAt).toISOString().slice(0, 10) : "",
      ]
        .map(csvCell)
        .join(";"),
    );
  }

  const csv = "\uFEFF" + lines.join("\r\n") + "\r\n";
  const stamp = new Date().toISOString().slice(0, 10);
  console.log(`[intern/adatok/export] ${identity.email} rows=${lines.length - 1}`);

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rez-korut-adatok-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
