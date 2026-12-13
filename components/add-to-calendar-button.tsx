"use client";

import { IconGoogleCalendar } from "@/components/icons";
import { generateGoogleCalendarUrl } from "@/lib/calendar-url";
import type { Concert } from "@/lib/upcoming-concerts";

type AddToCalendarButtonProps = {
  concert: Concert;
  /**
   * Show „Naptárba” at every width. The card next to a concert title has no room
   * for it on a phone, so there the label waits for md; in the archive's action
   * row it sits beside a text button and an unlabelled icon would be a guess.
   */
  showLabel?: boolean;
};

export default function AddToCalendarButton({ concert, showLabel = false }: AddToCalendarButtonProps) {
  const href = generateGoogleCalendarUrl(concert);
  if (!href) return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 p-2.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/20 hover:border-primary/50 md:px-3 md:py-1.5"
      aria-label={`Naptárba mentés: ${concert.title}`}
    >
      <IconGoogleCalendar className="size-3.5" />
      <span className={showLabel ? "inline" : "hidden md:inline"}>Naptárba</span>
    </a>
  );
}