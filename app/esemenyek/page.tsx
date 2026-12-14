import type { Metadata } from "next";
import BottomNav from "@/components/bottom-nav";
import ProgrammeEntry from "@/components/programme-entry";
import ProgrammeReveal from "@/components/programme-reveal";
import { getUpcomingConcerts, getArchivedConcerts, type Concert } from "@/lib/upcoming-concerts";
import { groupByYear, programmeTotals, yearSpan } from "@/lib/programme";
import { withTicketUrls } from "@/lib/tickets-public";

export const metadata: Metadata = {
  title: "Események – Réz körút",
  description: "A Réz körút rézfúvós szeptett koncertjei és fellépései.",
  openGraph: {
    title: "Események – Réz körút",
    description: "A Réz körút rézfúvós szeptett koncertjei és fellépései.",
    url: "https://rezkorut.hu/esemenyek",
    // A page openGraph block replaces the layout's, images included: without this
    // the shared link has no picture at all.
    images: [{ url: "/hero.jpg", width: 2048, height: 1365, alt: "Réz körút – események" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Események – Réz körút",
    description: "A Réz körút rézfúvós szeptett koncertjei és fellépései.",
    images: ["/hero.jpg"],
  },
};

export const dynamic = "force-dynamic";

/**
 * The arm script runs before the entries paint: it appends the one rule that
 * hides an entry until it arrives, then hands over to
 * components/programme-reveal. It writes a <style> rather than a class on
 * <html> deliberately — a class added before hydration is a hydration
 * mismatch, a rule is not. Under reduced motion nothing is hidden at all, and
 * if the reveal never reports in (script blocked, React failed) the failsafe
 * takes the rule straight back out.
 */
const ARM_REVEAL = `try{if(!matchMedia('(prefers-reduced-motion: reduce)').matches){var s=document.createElement('style');s.id='programme-arm';s.textContent='[data-programme-row]:not([data-in]){opacity:0}';document.head.appendChild(s);setTimeout(function(){if(!document.querySelector('[data-programme-list][data-live]')){var a=document.getElementById('programme-arm');if(a)a.remove()}},2500)}}catch(e){}`;

const RUNNING_HEAD_ITEM = "text-[11px] tracking-[0.14em] uppercase";

/** The running head counts the record; it is derived, never typed by hand. */
function RunningHead({ concerts }: { concerts: Concert[] }) {
  const totals = programmeTotals(concerts);
  const span = yearSpan(concerts);
  return (
    // Three equal outer tracks, an auto middle one: the centre label sits on the
    // page's centre line whatever the two side labels are long. (space-between
    // only centres when both ends happen to be the same width, which they never
    // are.) On a phone the third item is gone, so the grid is two tracks.
    <p
      className={`grid grid-cols-[1fr_auto] items-baseline gap-x-3 border-b border-neutral-border pb-2.5 text-ink-muted sm:grid-cols-[1fr_auto_1fr] ${RUNNING_HEAD_ITEM}`}
    >
      <span className="text-left">Réz körút</span>
      <span className="text-center">{span ? `Események ${span}` : "Események"}</span>
      <span className="hidden text-right sm:block">{totals.concerts} hangverseny</span>
    </p>
  );
}

/** Section heading — a chapter label, not a poster. The year marks are the display type. */
function SectionLabel({ children, id }: { children: React.ReactNode; id: string }) {
  return (
    <h2 id={id} className="mt-8 text-[11px] tracking-[0.22em] text-primary uppercase">
      {children}
    </h2>
  );
}

function Runs({ concerts, upcoming = false }: { concerts: Concert[]; upcoming?: boolean }) {
  const runs = groupByYear(concerts);
  let emitted = 0;
  return (
    <>
      {runs.map((run) =>
        run.concerts.map((concert, index) => {
          const element = (
            <ProgrammeEntry
              key={`${concert.date}-${concert.title}`}
              concert={concert}
              first={emitted === 0}
              yearStart={index === 0}
              upcoming={upcoming}
            />
          );
          emitted += 1;
          return element;
        }),
      )}
    </>
  );
}

export default async function EsemenyekPage() {
  const [upcomingConcerts, archivedConcerts] = await Promise.all([
    getUpcomingConcerts(),
    getArchivedConcerts(),
  ]);
  // null = fetch error → hide section; [] = fetched but empty → hide section.
  // Ticket CTA: the on-sale annotation decides per concert (fail-closed in the lib).
  const displayedUpcoming =
    upcomingConcerts && upcomingConcerts.length > 0
      ? await withTicketUrls(upcomingConcerts)
      : null;
  const displayedArchived = archivedConcerts && archivedConcerts.length > 0 ? archivedConcerts : null;
  const all = [...(displayedUpcoming ?? []), ...(displayedArchived ?? [])];

  return (
    <div className="flex min-h-screen flex-col bg-background-dark text-neutral-100">
      <script dangerouslySetInnerHTML={{ __html: ARM_REVEAL }} />

      <header className="sticky top-0 z-50 border-b border-neutral-border bg-background-dark/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-center px-6 md:px-8">
          <h1 className="font-display text-lg font-bold tracking-tight uppercase">Események</h1>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 pb-[calc(6rem+env(safe-area-inset-bottom))]">
        <div className="w-full px-6 pt-6 md:px-8 md:pt-8">
          {all.length > 0 ? <RunningHead concerts={all} /> : null}

          {displayedUpcoming && (
            <section aria-labelledby="upcoming">
              <SectionLabel id="upcoming">Közelgő</SectionLabel>
              <ProgrammeReveal>
                <Runs concerts={displayedUpcoming} upcoming />
              </ProgrammeReveal>
            </section>
          )}

          {displayedArchived && (
            <section aria-labelledby="archive">
              <SectionLabel id="archive">Archív</SectionLabel>
              <ProgrammeReveal>
                <Runs concerts={displayedArchived} />
              </ProgrammeReveal>
            </section>
          )}
        </div>
      </main>

      <BottomNav active="esemenyek" />
    </div>
  );
}
