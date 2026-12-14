"use client";

import { useEffect, useRef } from "react";

/**
 * The archive's one motion.
 *
 * Each entry rises 10px and fades in as it reaches the page; within a year run
 * the one before it is 55ms ahead, the delay stops growing at the eighth row so
 * a long run never becomes a queue, and the count restarts at each year mark. A
 * row is revealed once and never replays.
 *
 * The hiding is a single rule the page appends to <head> before the entries
 * paint (see ARM_REVEAL in app/esemenyek/page.tsx) — a rule rather than a class
 * on <html>, because a class set before hydration is a hydration mismatch.
 * This component marks its container `data-live` on mount so the page's
 * failsafe can tell "the reveal is running" from "React never arrived", and
 * then reveals rows by measurement on scroll rather than with an
 * IntersectionObserver: one code path, works the same in every browser, and a
 * row that is on screen when the effect runs is revealed immediately instead of
 * waiting for an observer's first callback.
 */
export default function ProgrammeReveal({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = root.current;
    if (!container) return;
    container.setAttribute("data-live", "1");

    const rows = Array.from(container.querySelectorAll<HTMLElement>("[data-programme-row]"));
    if (rows.length === 0) return;

    // --i drives the stagger: it counts within a year run and stops at eight, so
    // the first entry of a new year always arrives on the beat.
    let index = 0;
    for (const row of rows) {
      if (row.hasAttribute("data-year-start")) index = 0;
      row.style.setProperty("--i", String(Math.min(index, 8)));
      index += 1;
    }

    let pending = rows.length;
    const reveal = (row: HTMLElement) => {
      row.setAttribute("data-in", "1");
      pending -= 1;
      // The arrival is a CSS animation; an animation that never advances (a
      // background tab, a throttled compositor, a headless browser) would hold
      // the row at its `from` keyframe — opacity 0 — for as long as it is
      // stalled. This is the guarantee that cannot happen: a moment after the
      // animation should have ended, any still-running animation on the row is
      // finished outright. Finished, `backwards` fill stops applying and the
      // row sits at its own opacity: 1.
      const stagger = Number(row.style.getPropertyValue("--i")) * 55;
      window.setTimeout(() => {
        for (const animation of row.getAnimations?.() ?? []) {
          try {
            animation.finish();
          } catch {
            // A zero playback rate cannot be finished; the row is already at
            // its own styles in that case, so there is nothing to force.
          }
        }
      }, stagger + 480 + 200);
    };

    // A row arrives when its top edge has crossed the last 6% of the viewport.
    const measure = () => {
      const horizon = window.innerHeight * 0.94;
      for (const row of rows) {
        if (row.hasAttribute("data-in")) continue;
        if (row.getBoundingClientRect().top < horizon) reveal(row);
      }
      if (pending <= 0) teardown();
    };

    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };

    function teardown() {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    measure();

    // Backstop: the motion is decoration, so nothing on the page may stay
    // invisible because an event did not arrive. After four seconds every row
    // is simply there — a reader who has not scrolled yet has not missed
    // anything, and a browser that swallows scroll events cannot hide the
    // archive.
    const backstop = window.setTimeout(() => {
      for (const row of rows) if (!row.hasAttribute("data-in")) reveal(row);
    }, 4000);

    return () => {
      window.clearTimeout(backstop);
      if (frame) window.cancelAnimationFrame(frame);
      teardown();
    };
  }, []);

  return (
    <div ref={root} data-programme-list>
      {children}
    </div>
  );
}
