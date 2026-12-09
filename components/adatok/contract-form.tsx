"use client";

import { useMemo, useState } from "react";

import { CONTRACT_FIELDS, missingContractFields, type ContractData } from "@/lib/contract-fields";

/**
 * One person's contract data form. Used by both roles: a member sees only
 * their own row, an admin sees the row of whoever they picked in the list.
 * The server decides again on POST — this component never sends a role.
 */
export default function ContractForm({
  personId,
  personName,
  initialData,
  updatedAt,
  updatedBy,
  canEdit,
}: {
  personId: string;
  personName: string;
  initialData: ContractData;
  updatedAt: string | null;
  updatedBy: string | null;
  canEdit: boolean;
}) {
  const [data, setData] = useState<ContractData>(initialData);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const missing = useMemo(() => missingContractFields(data), [data]);

  function change(key: string, value: string) {
    setData((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
    setSaved(null);
    setError(null);
  }

  async function save() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/intern/adatok", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ person_id: personId, data }),
        credentials: "same-origin",
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(body.error || "A mentés nem sikerült.");
        return;
      }
      setSaved(new Date().toLocaleString("hu-HU", { dateStyle: "short", timeStyle: "short" }));
      setDirty(false);
    } catch {
      setError("Hálózati hiba mentés közben.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-neutral-border bg-neutral-dark p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-neutral-100">{personName}</h2>
        <span className={missing.length ? "text-xs text-amber-400" : "text-xs text-emerald-400"}>
          {missing.length ? `${missing.length} mező hiányzik` : "kitöltve"}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {CONTRACT_FIELDS.map((field) => (
          <label key={field.key} className={field.wide ? "sm:col-span-2" : undefined}>
            <span className="mb-1 block text-xs text-neutral-400">
              {field.label}
              {field.required && <span className="text-neutral-500"> *</span>}
            </span>
            <input
              type={field.type}
              value={data[field.key] ?? ""}
              placeholder={field.placeholder}
              disabled={!canEdit}
              onChange={(e) => change(field.key, e.target.value)}
              className="w-full rounded-lg border border-neutral-border bg-neutral-900 px-3 py-2 text-sm text-neutral-100 placeholder:text-neutral-600 outline-none focus:border-primary disabled:opacity-60"
            />
          </label>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {canEdit && (
          <button
            type="button"
            onClick={save}
            disabled={busy}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-neutral-900 transition-opacity hover:opacity-80 disabled:opacity-60"
          >
            {busy ? "Mentés…" : "Mentés"}
          </button>
        )}
        {saved && <span className="text-xs text-emerald-400">Mentve: {saved}</span>}
        {dirty && !saved && <span className="text-xs text-neutral-500">Nem mentett változás</span>}
        {error && <span className="text-xs text-amber-400">{error}</span>}
      </div>

      {updatedAt && (
        <p className="mt-3 text-[11px] text-neutral-500">
          Utolsó módosítás: {new Date(updatedAt).toLocaleString("hu-HU", { dateStyle: "short", timeStyle: "short" })}
          {updatedBy ? ` — ${updatedBy}` : ""}
        </p>
      )}
    </div>
  );
}
