import Link from "next/link";

import InternGate from "@/components/intern-gate";
import { InternTitle } from "@/components/intern-title";
import KoncertekScreen from "@/components/koncertek/KoncertekScreen";
import type { ApiConcert, TacitoStatus } from "@/components/koncertek/types";
import { fetchInternApi } from "@/lib/intern-ssr";
import { getInternIdentity } from "@/lib/intern-server-auth";

export const dynamic = "force-dynamic";

/**
 * /intern/koncertek — the „Koncertek” dashboard (card 06).
 *
 * Cookie-gated like the other intern pages, but the authed view is
 * server-rendered: the page fetches the card 02 intern APIs with the
 * incoming cookie (list + TACITo health) and hands the payloads to the
 * client dashboard, which re-reads the same endpoints after every mutation.
 * Without the cookie the page renders the same password gate as /intern.
 */
export default async function KoncertekPage() {
  const identity = await getInternIdentity();
  if (!identity) {
    return <InternGate nextPath="/intern/koncertek" />;
  }
  if (identity.role !== "admin") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background-dark px-6">
        <div className="w-full max-w-xs text-center">
          <InternTitle />
          <p className="mb-4 text-sm text-neutral-300">Ehhez a felülethez admin jogosultság kell.</p>
          <Link href="/intern" className="text-xs text-primary transition-opacity hover:opacity-80">
            ← Vissza az intern oldalra
          </Link>
        </div>
      </div>
    );
  }

  const [list, status] = await Promise.all([
    fetchInternApi<{ concerts: ApiConcert[] }>("/api/intern/koncertek"),
    fetchInternApi<TacitoStatus>("/api/intern/tacito/status"),
  ]);

  return (
    <KoncertekScreen
      initialConcerts={list?.concerts ?? null}
      initialStatus={status}
    />
  );
}
