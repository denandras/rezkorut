import type { CellState, SchedMark, SchedPerson } from "@/lib/beosztas";

/**
 * Client for /api/intern/beosztas.
 *
 * The scheduler used to call Supabase from the browser with the anon key and
 * allow-all RLS — availability was publicly writable. Every call now goes
 * through the API route, which verifies the signed intern session and uses the
 * service-role key server-side.
 *
 * Errors are returned as `{ error }` like a Supabase result so the existing
 * offline/outbox handling in useSchedule.ts keeps working unchanged.
 */

type Result<T> = { data?: T; error: { message: string } | null };

async function request<T>(body?: Record<string, unknown>, query = "", method?: "GET" | "POST"): Promise<Result<T>> {
  try {
    const res = await fetch(`/api/intern/beosztas${query}`, {
      method: method ?? (body ? "POST" : "GET"),
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
      cache: "no-store",
    });
    const json = (await res.json().catch(() => ({}))) as T & { error?: string; rows?: T };
    if (!res.ok) return { error: { message: json.error || `HTTP ${res.status}` } };
    return { data: (json.rows ?? json) as T, error: null };
  } catch (e) {
    // Network failure: the caller's isNetworkError() must see this text.
    return { error: { message: e instanceof Error ? `fetch failed: ${e.message}` : "fetch failed" } };
  }
}

export const schedApi = {
  people: () => request<SchedPerson[]>(undefined, "?table=people"),
  marks: () => request<SchedMark[]>(undefined, "?table=marks"),
  slots: () => request<{ slot: number; start_time: string; end_time: string }[]>(undefined, "?table=slots"),
  locks: () => request<Record<string, unknown>[]>(undefined, "?table=locks"),

  upsertMark: (person_id: string, day: string, slot: number, state: CellState) =>
    request({ action: "upsertMark", person_id, day, slot, state }),
  upsertMarks: (rows: { person_id: string; day: string; slot: number; state: CellState }[]) =>
    request({ action: "upsertMarks", rows }),
  deleteMark: (person_id: string, day: string, slot: number) =>
    request({ action: "deleteMark", person_id, day, slot }),
  clearMarks: (people: string[], days: string[]) => request<{ removed: number }>({ action: "clearMarks", people, days }),
  audit: (audit_action: string, detail: Record<string, unknown>) => request({ action: "audit", audit_action, detail }),

  addPerson: (name: string, sort_order: number) => request<SchedPerson>({ action: "addPerson", name, sort_order }),
  deletePerson: (id: string) => request({ action: "deletePerson", id }),
  updatePerson: (id: string, patch: { visible?: boolean; name?: string }) =>
    request({ action: "updatePerson", id, ...patch }),

  upsertSlot: (slot: number, start_time: string, end_time: string) =>
    request({ action: "upsertSlot", slot, start_time, end_time }),

  upsertLock: (key: string, holder: string, expires_at: string) =>
    request({ action: "upsertLock", key, holder, expires_at }),
  deleteLock: (key: string, holder?: string) => request({ action: "deleteLock", key, holder }),
  sweepLocks: () => request({ action: "sweepLocks" }),
};

export type { Result };
