import Link from "next/link";

import ContractForm from "@/components/adatok/contract-form";
import InternGate from "@/components/intern-gate";
import { InternTitle } from "@/components/intern-title";
import { isContractComplete, missingContractFields } from "@/lib/contract-fields";
import { getInternIdentity } from "@/lib/intern-server-auth";
import { getAdminDb } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

/**
 * /intern/adatok — contract data ("Adatok szerződéshez").
 *
 * Member: their own block only, editable. No list, no counts of other people.
 * Admin: the same form for anyone, plus a fill-status list and the CSV export.
 * The page is server-rendered so nothing about other members is ever sent to a
 * member's browser.
 */
export default async function AdatokPage({
  searchParams,
}: {
  searchParams: Promise<{ p?: string }>;
}) {
  const identity = await getInternIdentity();
  if (!identity) return <InternGate nextPath="/intern/adatok" />;

  const db = getAdminDb();
  const isAdmin = identity.role === "admin";

  if (!db) {
    return <Shell title="Adatok szerződéshez">Az adatbázis nem elérhető.</Shell>;
  }

  if (!isAdmin) {
    if (!identity.personId) {
      return (
        <Shell title="Adatok szerződéshez">
          A fiókodhoz nincs próbarend-profil kapcsolva, ezért nincs mit kitöltened. Szólj Dénesnek.
        </Shell>
      );
    }
    const { data: person } = await db.from("sched_people").select("id, name").eq("id", identity.personId).maybeSingle();
    const { data: row } = await db
      .from("intern_contract_data")
      .select("data, updated_at, updated_by")
      .eq("person_id", identity.personId)
      .maybeSingle();
    return (
      <Shell title="Adatok szerződéshez">
        <ContractForm
          personId={identity.personId}
          personName={person?.name ?? "Saját adatok"}
          initialData={(row?.data ?? {}) as Record<string, string>}
          updatedAt={(row?.updated_at as string) ?? null}
          updatedBy={(row?.updated_by as string) ?? null}
          canEdit
        />
      </Shell>
    );
  }

  const selectedId = (await searchParams).p ?? identity.personId ?? "";
  const [{ data: people }, { data: rows }] = await Promise.all([
    db.from("sched_people").select("id, name, sort_order").order("sort_order", { ascending: true }),
    db.from("intern_contract_data").select("person_id, data"),
  ]);

  const byPerson = new Map<string, Record<string, string>>();
  for (const row of rows ?? []) byPerson.set(row.person_id as string, (row.data ?? {}) as Record<string, string>);

  const selected = (people ?? []).find((p) => p.id === selectedId) ?? null;
  const selectedRow = selected ? byPerson.get(selected.id as string) ?? {} : {};
  const { data: selectedMeta } = selected
    ? await db
        .from("intern_contract_data")
        .select("updated_at, updated_by")
        .eq("person_id", selected.id as string)
        .maybeSingle()
    : { data: null };

  return (
    <Shell title="Adatok szerződéshez">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-neutral-400">Admin nézet — mindenki adata szerkeszthető.</p>
        <a
          href="/api/intern/adatok/export"
          className="rounded-lg border border-primary/40 px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/10"
        >
          CSV letöltés
        </a>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {(people ?? []).map((person) => {
          const data = byPerson.get(person.id as string);
          const done = isContractComplete(data ?? {});
          const active = person.id === selectedId;
          return (
            <Link
              key={person.id as string}
              href={`/intern/adatok?p=${person.id}`}
              className={`rounded-lg border px-3 py-2 text-sm transition-colors ${
                active
                  ? "border-primary/60 bg-primary/10 text-neutral-100"
                  : "border-neutral-border bg-neutral-dark/60 text-neutral-300 hover:border-primary/40"
              }`}
            >
              <span className="block truncate">{person.name as string}</span>
              <span className={`mt-0.5 block text-[11px] ${done ? "text-emerald-400" : "text-amber-400"}`}>
                {done ? "kitöltve" : `${missingContractFields(data ?? {}).length} hiányzik`}
              </span>
            </Link>
          );
        })}
      </div>

      {selected ? (
        <ContractForm
          key={selected.id as string}
          personId={selected.id as string}
          personName={selected.name as string}
          initialData={selectedRow}
          updatedAt={(selectedMeta?.updated_at as string) ?? null}
          updatedBy={(selectedMeta?.updated_by as string) ?? null}
          canEdit
        />
      ) : (
        <p className="text-sm text-neutral-400">Válassz valakit a listából.</p>
      )}
    </Shell>
  );
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background-dark">
      <main className="mx-auto w-full max-w-3xl px-4 pb-24 pt-8">
        <div className="mb-5 flex items-center justify-between">
          <InternTitle />
          <Link href="/intern" className="text-xs text-neutral-400 transition-colors hover:text-primary">
            ← Intern
          </Link>
        </div>
        <h1 className="mb-4 font-display text-lg font-semibold text-neutral-100">{title}</h1>
        {children}
      </main>
    </div>
  );
}
