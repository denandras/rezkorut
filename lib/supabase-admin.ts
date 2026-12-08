import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-side Supabase client (service role).
 *
 * The kanban and the rehearsal scheduler used to talk to Supabase from the
 * BROWSER with the anon key and allow-all RLS — anyone who opened devtools
 * could read or rewrite band tasks and availability. Those tables are now
 * reached only through /api/intern/* routes that verify the signed intern
 * session; the anon key stays out of the client bundle entirely.
 */

let cached: SupabaseClient | null = null;

export function getAdminDb(): SupabaseClient | null {
  if (cached) return cached;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  cached = createClient(url, key, { auth: { persistSession: false } });
  return cached;
}
