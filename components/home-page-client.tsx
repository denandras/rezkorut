"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import BottomNav from "@/components/bottom-nav";
import ConcertCard from "@/components/concert-card";
import type { Concert } from "@/lib/upcoming-concerts";
import { useEffect, useRef } from "react";
import {
  IconInstagram,
  IconYouTube,
  IconFacebook,
  IconSpotify,
  IconAppleMusic,
  IconDeezer,
  IconTidal,
} from "@/components/icons";

type PlatformLink = {
  kind: "spotify" | "apple-music" | "deezer" | "tidal";
  label: string;
  href: string;
};

type Release = {
  badge: string;
  title: string;
  description: string;
  detailHref: string;
  platforms: PlatformLink[];
};

const terezPlatforms: PlatformLink[] = [
  {
    kind: "spotify",
    label: "Spotify",
    href: "https://open.spotify.com/album/6NHNHkieFvxGOOyEwuz9YP?si=LJ-qyQFBTeW9RkWmKVwgIQ",
  },
  {
    kind: "apple-music",
    label: "Apple Music",
    href: "https://music.apple.com/hu/album/te-r%C3%A9z-k%C3%B6r%C3%BAt/1848370488",
  },
  {
    kind: "deezer",
    label: "Deezer",
    href: "https://link.deezer.com/s/31roFldFv9CTyMYReeYK2",
  },
  {
    kind: "tidal",
    label: "Tidal",
    href: "https://tidal.com/album/469100543/u",
  },
];

const madmanPlatforms: PlatformLink[] = [
  {
    kind: "spotify",
    label: "Spotify",
    href: "https://open.spotify.com/search/Madman's%20Treasure%20Szab%C3%B3%20Benedek",
  },
  {
    kind: "deezer",
    label: "Deezer",
    href: "https://link.deezer.com/s/32PR1xWdio8vHcy2RWQei",
  },
  {
    kind: "tidal",
    label: "Tidal",
    href: "https://tidal.com/album/507948509/u",
  },
];

function PlatformIcon({ kind }: { kind: PlatformLink["kind"] }) {
  if (kind === "spotify") return <IconSpotify className="size-4" />;
  if (kind === "apple-music") return <IconAppleMusic className="size-4" />;
  if (kind === "deezer") return <IconDeezer className="size-4" />;
  return <IconTidal className="size-4" />;
}

function platformAccent(kind: PlatformLink["kind"]) {
  if (kind === "spotify") {
    return "text-[#1ED760] border-[#1ED760]/60 bg-[#1ED760]/10 hover:bg-[#1ED760]/20";
  }
  if (kind === "apple-music") {
    return "text-[#FC3C44] border-[#FC3C44]/60 bg-[#FC3C44]/10 hover:bg-[#FC3C44]/20";
  }
  if (kind === "deezer") {
    return "text-[#A238FF] border-[#A238FF]/60 bg-[#A238FF]/10 hover:bg-[#A238FF]/20";
  }
  return "text-[#00FFFF] border-[#00FFFF]/60 bg-[#00FFFF]/10 hover:bg-[#00FFFF]/20";
}

const releases: Release[] = [
  {
    badge: "Kislemez",
    title: "Szabó Benedek – Madman's Treasure",
    description:
      "A mű szerzője Szabó Benedek, 2024-ben éppen október 28-án elhunyt tubásunk, barátunk; ezzel a felvétellel az ő képzelőereje és szíve előtt tisztelgünk.",
    detailHref: "/madmans-treasure",
    platforms: madmanPlatforms,
  },
  {
    badge: "Kislemez",
    title: "Szabó Benedek – (Te)Réz körút",
    description:
      "Egy játékos, szatirikus utazás Budapest 4-6-os villamosának vonalán rézfúvós szeptettünktől.",
    detailHref: "/terez-korut",
    platforms: terezPlatforms,
  },
];

export default function HomePageClient({
  upcomingConcerts,
}: {
  upcomingConcerts: Concert[] | null;
}) {
  const router = useRouter();
  const heroRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const nodes = Array.from(
      document.querySelectorAll<HTMLElement>("[data-reveal]"),
    );
    if (!nodes.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -6% 0px" },
    );

    const raf = window.requestAnimationFrame(() => {
      nodes.forEach((node) => observer.observe(node));
    });

    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-background-dark text-neutral-100">
      <main className="flex-1 pb-24">
        {/* Hero */}
        <section
          ref={heroRef}
          className="relative flex w-full flex-col justify-end overflow-hidden md:min-h-[max(82dvh,320px)]"
          style={{ aspectRatio: "2048 / 1365", maxHeight: "88dvh" }}
        >
          {/* Hero image */}
          <div
            className="absolute inset-0"
            style={{
              WebkitMaskImage:
                "linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 86%, rgba(0,0,0,0.35) 95%, rgba(0,0,0,0) 100%)",
              maskImage:
                "linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 86%, rgba(0,0,0,0.35) 95%, rgba(0,0,0,0) 100%)",
            }}
          >
            <Image
              src="/hero.jpg"
              alt="Réz körút"
              fill
              priority
              sizes="100vw"
              className="object-cover object-center"
            />
          </div>
          {/* Dark overlay: keep image center clearer, start fade lower */}
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(to top, rgba(11,26,16,0.9) 0%, rgba(11,26,16,0.88) 18%, rgba(11,26,16,0.62) 34%, rgba(11,26,16,0.28) 50%, rgba(11,26,16,0.1) 63%, rgba(11,26,16,0.02) 76%, rgba(11,26,16,0) 100%)",
            }}
          />
          {/* Champagne glow */}
          <div
            className="absolute inset-0 opacity-20"
            style={{
              background:
                "radial-gradient(ellipse 80% 60% at 30% 60%, rgba(230,213,163,0.3) 0%, transparent 70%)",
            }}
          />

        </section>

        {/* Title block – flows below hero on mobile, overlaps it on desktop */}
        <div className="relative z-10 px-6 pt-6 md:-mt-52 md:px-12 md:pb-14 md:pt-0">
            <div
              data-reveal
              style={
                {
                  "--reveal-delay": "60ms",
                } as React.CSSProperties
              }
              className="relative"
            >
              <h1 className="font-display mb-4 text-6xl font-bold leading-none tracking-tighter text-white md:text-8xl">
                Réz körút
              </h1>
              <div className="relative w-fit">
                <div className="mb-3 flex items-center gap-3">
                  <div className="h-px w-10 bg-primary" />
                  <p className="font-display text-xs font-bold tracking-[0.22em] text-primary uppercase md:text-sm">
                    Rézfúvós szeptett
                  </p>
                </div>
                <p
                  className="font-display text-2xl font-light italic text-neutral-300 md:text-3xl"
                  data-reveal
                  style={{ "--reveal-delay": "180ms" } as React.CSSProperties}
                >
                  Megállítjuk az időt.
                </p>
                {/* Trumpet mark - transparent render (megallitott-ido rig,
                    Aedrian1 model, CC BY 4.0). Absolutely positioned beside
                    the two-line text column, vertically centered on it:
                    out of flow, so vertical spacing stays identical to the
                    original layout on every platform. Width clamps to the
                    viewport so it hugs the text and never overflows. */}
                <div
                  className="absolute left-full top-1/2 ml-1.5 w-[clamp(48px,calc(100vw-282px),176px)] -translate-y-1/2 md:ml-[18px]"
                  aria-hidden="true"
                >
                  <style>{`
                    @media (prefers-reduced-motion: no-preference) {
                      @keyframes trumpetMarkFloat {
                        0%, 100% { transform: rotate(-1.2deg) translateY(0); }
                        50% { transform: rotate(1.2deg) translateY(-3px); }
                      }
                      .trumpet-mark-float {
                        animation: trumpetMarkFloat 6s ease-in-out infinite;
                        transform-origin: 50% 60%;
                      }
                    }
                  `}</style>
                  <Image
                    src="/trumpet-mark.png"
                    alt=""
                    width={640}
                    height={280}
                    className="trumpet-mark-float h-auto w-full"
                  />
                </div>
              </div>
            </div>
        </div>

        {/* Közelgő események – single heading on the landing (user request 2026-10-11);
            /esemenyek keeps its two-level Koncertjeink/Közelgő + Archív display structure.
            py-12 on mobile = same top padding as the Legújabb kiadásaink section. */}
        {upcomingConcerts && upcomingConcerts.length > 0 && (
          <section className="px-6 py-12 md:px-12 md:py-0" data-reveal>
            <div className="mb-4 flex items-end justify-between gap-3">
              <h2 className="font-display text-3xl leading-[0.9] font-bold tracking-tight text-white">
                Közelgő koncertjeink
              </h2>
            </div>

            <div className="relative grid gap-6 py-2 md:grid-cols-12 md:gap-8">
              <div className="relative md:col-span-8">
                <div className="relative z-10 space-y-3 md:pt-10">
                  {upcomingConcerts.map((concert) => (
                    <ConcertCard
                      key={`${concert.date}-${concert.title}`}
                      concert={concert}
                      showCalendar
                    />
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Latest releases */}
        <section className="px-6 py-12 md:px-12">
          <div className="mb-8" data-reveal>
            <h2 className="font-display text-2xl font-bold tracking-tight">
              Legújabb kiadásaink
            </h2>
          </div>

          <div className="space-y-4">
            {releases.map((release, index) => (
              <article
                key={release.title}
                data-reveal
                style={{
                  "--reveal-delay": `${80 + index * 80}ms`,
                } as React.CSSProperties}
                className="interactive-surface cursor-pointer rounded-xl border border-neutral-border bg-neutral-dark/40 p-5 transition-all hover:border-primary/40 hover:bg-neutral-dark"
                data-proximity
                data-proximity-strength="2.1"
                role="link"
                tabIndex={0}
                aria-label={`${release.title} részletei`}
                onClick={() => router.push(release.detailHref)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    router.push(release.detailHref);
                  }
                }}
              >
                <p className="mb-1 text-xs font-bold tracking-widest text-primary uppercase">
                  {release.badge}
                </p>
                <h3 className="font-display mb-2 text-xl font-semibold">{release.title}</h3>
                <p className="mb-4 text-sm text-neutral-300">{release.description}</p>

                <div className="flex items-center gap-2">
                  {release.platforms.map((platform) => (
                    <a
                      key={`${release.title}-${platform.label}`}
                      href={platform.href}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={platform.label}
                      title={platform.label}
                      onClick={(event) => event.stopPropagation()}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${platformAccent(platform.kind)}`}
                    >
                      <PlatformIcon kind={platform.kind} />
                    </a>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Footer */}
        <footer className="mt-12 border-t border-neutral-border px-6 py-8 md:px-12">
          <div className="mb-4 flex flex-wrap items-center gap-4">
            <a
              href="https://instagram.com/rezkorut"
              target="_blank"
              rel="noreferrer"
              aria-label="Instagram"
              className="text-neutral-400 transition-colors hover:text-primary"
            >
              <IconInstagram className="size-5" />
            </a>
            <a
              href="https://youtube.com/@rezkorut"
              target="_blank"
              rel="noreferrer"
              aria-label="YouTube"
              className="text-neutral-400 transition-colors hover:text-primary"
            >
              <IconYouTube className="size-5" />
            </a>
            <a
              href="https://facebook.com/people/R%C3%A9z-k%C3%B6r%C3%BAt/61571890856498"
              target="_blank"
              rel="noreferrer"
              aria-label="Facebook"
              className="text-neutral-400 transition-colors hover:text-primary"
            >
              <IconFacebook className="size-5" />
            </a>
            <a
              href="mailto:rezkorut@gmail.com"
              className="text-sm text-neutral-400 transition-colors hover:text-primary"
            >
              rezkorut@gmail.com
            </a>
            <a
              href="/jegyek/feltetelek"
              className="text-sm text-neutral-400 transition-colors hover:text-primary"
            >
              Adatkezelés
            </a>
          </div>
          <p className="text-xs text-ink-muted">
            Réz körút © {new Date().getFullYear()} • Rézfúvós szeptett portfólió • Budapest, Magyarország
          </p>
          <p className="mt-1 text-right text-xs text-ink-muted">
            Trumpet 3D: Aedrian1 (CC BY 4.0)
          </p>
        </footer>
      </main>

      <BottomNav active="home" />
    </div>
  );
}