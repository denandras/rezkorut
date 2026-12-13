import Link from "next/link";
import AddToCalendarButton from "@/components/add-to-calendar-button";
import { IconExternalLink } from "@/components/icons";
import { isNumbered, programmeOf, readConcertDate, type Work } from "@/lib/programme";
import type { Concert } from "@/lib/upcoming-concerts";

/**
 * One concert, set as an entry in the archive.
 *
 * Layout follows the programme-setting plate (design repo,
 * `rezkorut-programme-setting/v3`): the date left and the year right sharing a
 * baseline, the time and hall on one line beneath, the title at the widest
 * measure, then the works in columns — numeral, composer, work.
 *
 * Two rules from the brief are load-bearing here:
 *
 * 1. **No minimum height.** An entry is exactly as tall as what it carries. A
 *    concert with no programme is a date, a hall and a title; padding it out to
 *    match a seven-work evening turns the quiet entries into grey space at the
 *    same rate as the rich ones.
 * 2. **No numeral for a single work.** „01” against one line is noise; the
 *    numeral column only exists once there is an order to follow.
 */

const TICKET_CTA_CLASS =
  "inline-flex items-center justify-center rounded-full bg-primary px-4 py-2 text-sm font-semibold text-[#0b1a10] transition-opacity hover:opacity-90";

export type ProgrammeEntryProps = {
  concert: Concert;
  /** First entry of the page: no top rule, no chapter margin. */
  first?: boolean;
  /** First entry of its year: prints the year and opens the run. */
  yearStart?: boolean;
  /** Upcoming concerts may be bought and saved; past ones may not. */
  upcoming?: boolean;
};

export default function ProgrammeEntry({
  concert,
  first = false,
  yearStart = false,
  upcoming = false,
}: ProgrammeEntryProps) {
  const date = readConcertDate(concert.date);
  const works = programmeOf(concert);
  const numbered = isNumbered(works);
  const venue = concert.venue ? `${concert.location}, ${concert.venue}` : concert.location;

  // The calendar link only exists for a dated, timed, upcoming concert:
  // lib/calendar-url falls back to 19:00 for a missing time, which would put a
  // made-up hour in someone's calendar.
  const canSave = upcoming && Boolean(concert.time);

  // One primary action, two possible back ends. Our own ticketing wins when it
  // exists (`/jegyek/<id>`, sold here); otherwise the concert's own link becomes
  // the button — a band member types the external ticket page into the intern
  // form and the button appears, no ticket system needed. The intern form's
  // optional button label is honoured when it names an action („Regisztráció”),
  // and ignored when it only names a site („Jegyinfo”, „BMC”), where
  // „Jegyvásárlás” is the truthful label.
  const internalTicketUrl = upcoming ? concert.ticketUrl : undefined;
  const externalLink = upcoming && !internalTicketUrl ? concert.link : undefined;
  const rawLabel = externalLink?.label?.trim() ?? "";
  const ticketLabel =
    rawLabel && rawLabel !== "Jegyinfo" && rawLabel.length <= 24 ? rawLabel : "Jegyvásárlás";

  // Entry frame. Entries are separated by air, not by a rule above each one —
  // the only line left is the gold chapter mark that opens a year. No height
  // utilities anywhere.
  const frameClass = first
    ? "pt-6"
    : yearStart
      ? "mt-12 border-t border-primary/25 pt-7 md:mt-16 md:pt-9"
      : "pt-10";

  const dateClass = [
    "font-light leading-[1.1] tracking-[0.005em] text-neutral-50",
    "text-[clamp(1.1rem,1.45vw,1.4rem)]",
    // The leader: a gold hairline running from under the date into the gutter,
    // which turns „date ……… year” into one chapter head instead of two
    // unrelated things on the same line.
    yearStart
      ? "relative after:absolute after:-bottom-0.5 after:left-0 after:right-[-1rem] after:h-px after:bg-gradient-to-r after:from-primary/45 after:to-primary/20 md:after:right-[-2.5rem]"
      : "",
  ]
    .filter(Boolean)
    .join(" ");

  /**
   * Work rows. On a phone the composer and the work stack in the second
   * column; from md the composer gets its own 10.5rem track and the work runs
   * ragged to a 58ch measure.
   *
   * Without a numeral the numeral *track* still exists — as left padding. A
   * single-work entry drops the number because „01” says nothing, but it must
   * not drop the axis: composers and work titles have to line up from one
   * entry to the next, so the indent is kept and only the glyph is gone.
   */
  function rowClass(work: Work) {
    const parts = ["grid items-baseline gap-x-2 border-neutral-border/45 py-[5px] md:gap-x-3.5 md:py-1.5"];
    if (numbered) {
      parts.push("grid-cols-[1.9rem_minmax(0,1fr)]");
      parts.push(work.who ? "md:grid-cols-[2.2rem_10.5rem_minmax(0,1fr)]" : "md:grid-cols-[2.2rem_minmax(0,1fr)]");
    } else {
      // 1.9rem numeral track + 0.5rem gap on phones, 2.2rem + 0.875rem from md.
      parts.push("grid-cols-1 pl-[2.4rem] md:pl-[3.075rem]");
      parts.push(work.who ? "md:grid-cols-[10.5rem_minmax(0,1fr)]" : "md:grid-cols-1");
    }
    return parts.join(" ");
  }

  return (
    <article className={frameClass} data-programme-row data-year-start={yearStart ? "" : undefined}>
      <header>
        <div className="flex items-baseline justify-between gap-4 md:gap-10">
          <p className={dateClass}>
            {date.iso ? <time dateTime={date.iso}>{date.text}</time> : date.text}
          </p>
          {yearStart && date.year !== undefined && (
            <p
              data-year-mark={date.year}
              className="font-display text-[clamp(1.9rem,3.2vw,2.6rem)] leading-[0.9] font-light tracking-[-0.02em] text-primary tabular-nums"
            >
              {date.year}
            </p>
          )}
        </div>

        {/* The title comes straight after the date: the hall and the hour are
            details *of* a concert, so they follow its name rather than standing
            between the reader and it. */}
        <h3
          className={`${
            yearStart ? "mt-7" : "mt-3"
          } text-[clamp(21px,2.2vw,28px)] leading-[1.15] font-light tracking-[-0.005em] text-balance text-neutral-50`}
        >
          {concert.title}
        </h3>

        <p className="mt-2 flex flex-wrap items-baseline gap-x-3 text-[13px] leading-[1.5] text-ink-body">
          {concert.time && (
            <>
              <span className="tracking-[0.05em] whitespace-nowrap text-primary tabular-nums">
                {concert.time}
              </span>
              <span aria-hidden="true" className="text-ink-faint">
                ·
              </span>
            </>
          )}
          <span>{venue}</span>
        </p>
      </header>

      {works.length > 0 && (
        <ol className="mt-4 list-none" aria-label="Műsor">
          {works.map((work, index) => (
            <li key={`${index}-${work.what}`} className={`${rowClass(work)} ${index > 0 ? "border-t" : ""}`}>
              {numbered && (
                <span
                  aria-hidden="true"
                  className="text-[10.5px] tracking-[0.12em] text-primary tabular-nums"
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
              )}
              {work.who && (
                <span
                  className={`text-xs leading-[1.5] font-light tracking-[0.015em] text-primary ${
                    numbered ? "col-start-2 md:col-start-auto" : ""
                  }`}
                >
                  {work.who}
                </span>
              )}
              <span
                className={`mt-0.5 max-w-[58ch] text-[15px] leading-[1.45] text-pretty text-neutral-100 md:mt-0 ${
                  numbered ? "col-start-2 md:col-start-auto" : ""
                }`}
              >
                {work.what}
              </span>
            </li>
          ))}
        </ol>
      )}

      {(internalTicketUrl || externalLink || canSave) && (
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
          {internalTicketUrl && (
            <Link
              href={internalTicketUrl}
              className={TICKET_CTA_CLASS}
              aria-label={`Jegyvásárlás: ${concert.title}`}
            >
              Jegyvásárlás
            </Link>
          )}
          {externalLink && (
            <a
              href={externalLink.href}
              target="_blank"
              rel="noreferrer"
              className={TICKET_CTA_CLASS}
              aria-label={`${ticketLabel}: ${concert.title}`}
            >
              {ticketLabel}
              <IconExternalLink className="ml-1.5 size-4 align-[-2px]" aria-hidden="true" />
            </a>
          )}
          {canSave && <AddToCalendarButton concert={concert} showLabel />}
        </div>
      )}
    </article>
  );
}
