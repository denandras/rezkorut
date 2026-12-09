import BottomNav from "@/components/bottom-nav";
import InternGate from "@/components/intern-gate";
import { InternTitle } from "@/components/intern-title";
import {
  IconDocs,
  IconGallery,
  IconInfo,
  IconKanban,
  IconSchedule,
  IconScore,
  IconTicket,
  IconUsers,
  IconWaveform,
} from "@/components/icons";
import { getInternIdentity } from "@/lib/intern-server-auth";

export const dynamic = "force-dynamic";

/**
 * /intern — the intern hub. Same gate as every intern page, but the link list
 * is server-rendered and filtered by the role in the session cookie: members
 * never receive the "Koncertek" card in the HTML at all.
 */
type InternLink = {
  title: string;
  description: string;
  href: string;
  icon: (props: { className?: string }) => React.ReactElement;
  adminOnly?: boolean;
};

const links: InternLink[] = [
  {
    title: "Kanban",
    description: "Feladatkezelő – kották, próbák, koncertek",
    href: "/intern/kanban",
    icon: IconKanban,
  },
  {
    title: "Próbarend",
    description: "Próba-időpontok – ki ér rá mikor",
    href: "/intern/probarend",
    icon: IconSchedule,
  },
  {
    title: "Felvételek",
    description: "Réz körút hang- és videófelvételek",
    href: "/intern/media",
    icon: IconWaveform,
  },
  {
    title: "Képek",
    description: "Fotógaléria – mappák, képek, letöltés",
    href: "/intern/kepek",
    icon: IconGallery,
  },
  {
    title: "Kották",
    description: "Szeptett kottatár – PDF-ek letöltése",
    href: "/intern/kottak",
    icon: IconScore,
  },
  {
    title: "Dokumentumok & média",
    description: "Felhő – dokumentumok és médiafájlok",
    href: "https://storage.denandras.cloud/index.php/s/kXqjCsJMMTSgzkX",
    icon: IconDocs,
  },
  {
    title: "Infók, darabok, személyek",
    description: "Notion – együttes wiki",
    href: "https://rezkorut.notion.site/R-z-k-r-t-a6fb4a7d4bd8830b865081c4c1eb686a",
    icon: IconInfo,
  },
  {
    title: "Adatok szerződéshez",
    description: "Saját adataid – név, cím, adószám, bankszámla",
    href: "/intern/adatok",
    icon: IconUsers,
  },
  {
    title: "Koncertek",
    description: "Jegyek, eladások, beléptetés",
    href: "/intern/koncertek",
    icon: IconTicket,
    adminOnly: true,
  },
];

export default async function InternPage() {
  const identity = await getInternIdentity();
  if (!identity) {
    return <InternGate />;
  }

  const isAdmin = identity.role === "admin";
  const visibleLinks = links.filter((link) => !link.adminOnly || isAdmin);

  return (
    <div className="min-h-screen bg-background-dark">
      <main className="px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-16 md:flex md:min-h-screen md:items-center md:justify-center md:py-20">
        <div className="mx-auto w-full max-w-md md:max-w-sm">
          <InternTitle />
          {identity.email && (
            <p className="mb-4 text-center text-xs text-neutral-500">
              {identity.email} · {isAdmin ? "admin" : "tag"}
            </p>
          )}
          <div className="flex flex-col gap-3">
            {visibleLinks.map((link) => {
              const isInternal = link.href.startsWith("/");
              const Icon = link.icon;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  {...(isInternal ? {} : { target: "_blank", rel: "noreferrer" })}
                  className="group flex items-center gap-4 rounded-xl border border-neutral-border bg-neutral-dark/60 px-4 py-4 transition-colors hover:border-primary/50 hover:bg-neutral-dark active:bg-neutral-dark"
                >
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary transition-colors group-hover:border-primary/50 group-hover:bg-primary/15">
                    <Icon className="size-5" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-display text-base font-semibold text-neutral-100">
                      {link.title}
                    </span>
                    <span className="mt-0.5 text-xs text-neutral-400">{link.description}</span>
                  </span>
                  <svg
                    className="ml-1 size-4 shrink-0 text-neutral-600 transition-colors group-hover:text-primary/70"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                    aria-hidden="true"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </a>
              );
            })}
          </div>

          {isAdmin && (
            <div className="mt-6 rounded-xl border border-primary/25 bg-primary/5 px-4 py-4">
              <p className="mb-3 font-display text-sm font-semibold text-neutral-100">Számlázási adatok</p>
              <p className="text-sm font-semibold text-neutral-100">Dénes András Szilveszter</p>
              <p className="mb-3 text-xs text-neutral-400">egyéni vállalkozó, AAM, 25 év alatti</p>
              <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-1.5 text-xs">
                <dt className="text-neutral-500">székhely</dt>
                <dd className="text-neutral-200">1133 Budapest, Garam u. 23. I./9.</dd>
                <dt className="text-neutral-500">adószám</dt>
                <dd className="font-mono text-neutral-200">90416576-1-41</dd>
                <dt className="text-neutral-500">ny. sz.</dt>
                <dd className="font-mono text-neutral-200">59606316</dd>
                <dt className="text-neutral-500">számlaszám</dt>
                <dd className="font-mono text-neutral-200">11773133-00872032</dd>
                <dt className="text-neutral-500">közösségi adószám</dt>
                <dd className="font-mono text-neutral-200">HU90416576</dd>
              </dl>
            </div>
          )}
        </div>
      </main>
      <BottomNav active="none" />
    </div>
  );
}
