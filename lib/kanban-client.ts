import type { Task } from "@/lib/supabase";

/**
 * Client for /api/intern/kanban.
 *
 * The board used to talk to Supabase directly from the browser with the anon
 * key and allow-all RLS. Every call now goes through the API route, which
 * checks the signed intern session and uses the service-role key server-side.
 */

async function call<T>(body?: Record<string, unknown>): Promise<T> {
  const res = await fetch("/api/intern/kanban", {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return data;
}

export const kanbanApi = {
  async list(): Promise<Task[]> {
    const { tasks } = await call<{ tasks: Task[] }>();
    return tasks ?? [];
  },
  async create(values: Partial<Task>): Promise<Task | undefined> {
    const { task } = await call<{ task: Task }>({ action: "create", ...values });
    return task;
  },
  async update(id: string, values: Partial<Task>): Promise<Task | undefined> {
    const { task } = await call<{ task: Task }>({ action: "update", id, ...values });
    return task;
  },
  async remove(id: string): Promise<void> {
    await call({ action: "delete", id });
  },
  async archiveDone(): Promise<void> {
    await call({ action: "archiveDone" });
  },
};

/**
 * Live updates without a websocket: poll the API while the tab is visible.
 * Returns a cleanup function.
 */
export function pollTasks(onChange: () => void, everyMs = 20000) {
  const tick = () => {
    if (document.visibilityState === "visible") onChange();
  };
  const id = window.setInterval(tick, everyMs);
  document.addEventListener("visibilitychange", tick);
  return () => {
    window.clearInterval(id);
    document.removeEventListener("visibilitychange", tick);
  };
}
