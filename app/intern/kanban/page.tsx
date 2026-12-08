"use client";

import { useState, useEffect } from "react";
import BottomNav from "@/components/bottom-nav";
import InternGate from "@/components/intern-gate";
import { useInternAuth } from "@/lib/intern-auth";
import KanbanBoard from "@/components/kanban/Board";

export default function KanbanPage() {
  const { authed, refresh } = useInternAuth();

  useEffect(() => {
  }, []);

  if (authed === null) return null;

  if (!authed) return <InternGate onSuccess={refresh} />;

  return (
    // Mobile: min-h-dvh + no overflow lock → the PAGE scrolls and columns grow
    // with their content (no internal column scrolling). Desktop: fixed-height
    // board — the page never scrolls; columns scroll internally (2026-10-08).
    <div className="flex min-h-dvh flex-col bg-background-dark md:h-dvh md:overflow-hidden">
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-4 w-full flex flex-col md:h-full">
        {/* Back link */}
        <div className="mb-2 shrink-0">
          <a
            href="/intern"
            className="inline-flex items-center gap-1.5 text-xs text-neutral-500 hover:text-primary transition-colors"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            Vissza az internhez
          </a>
        </div>
        <div className="md:flex-1 md:min-h-0">
          <KanbanBoard />
        </div>
      </main>
      <BottomNav active="none" />
    </div>
  );
}