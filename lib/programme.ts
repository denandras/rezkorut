import type { Concert } from "@/lib/upcoming-concerts";

/**
 * The concert programme, read as data rather than as display strings.
 *
 * The S3 markdown stores each item as one human string: „Szabó Benedek:
 * (Te)Réz körút”, „W. A. Mozart – Sinfonia Concertante (Kv. 364)”, or a bare
 * sentence with no composer at all („Koprodukció Szende Natalie elektronikus
 * zenei előadóval”). The archive page sets composer and work in separate
 * columns, so the split has to happen here — once, with a rule that is the
 * same for every entry, rather than in the page's JSX.
 */

export type Work = {
  /** Composer/performer column. Absent for a note that names no one. */
  who?: string;
  /** The work title (or the whole note when no composer is separable). */
  what: string;
};

/**
 * A name longer than this is not a composer but a sentence that happens to
 * contain a colon or a dash. Hungarian work titles routinely carry both
 * („RA gombostűi (in memoriam Morton Feldman) – ősbemutató”), so the guard is
 * length, not punctuation.
 */
const WHO_MAX = 40;

/**
 * Splits one programme item into composer and work.
 *
 * `": "` wins over `" – "` because the curated S3 lines use a colon for the
 * unambiguous case and an en dash inside titles („Suite from Dardanus – 1.
 * tétel”). Whatever is left over is a note and keeps its whole text.
 */
export function parseWork(raw: string): Work {
  const item = raw.trim();
  const colon = item.indexOf(": ");
  if (colon > 0 && colon <= WHO_MAX) {
    return { who: item.slice(0, colon).trim(), what: item.slice(colon + 2).trim() };
  }
  const dash = item.indexOf(" – ");
  if (dash > 0 && dash <= WHO_MAX) {
    return { who: item.slice(0, dash).trim(), what: item.slice(dash + 3).trim() };
  }
  return { what: item };
}

/** A concert's programme as structured works (empty when it has none). */
export function programmeOf(concert: Concert): Work[] {
  return (concert.program ?? []).map(parseWork).filter((work) => work.what.length > 0);
}

/**
 * Should the work rows carry a numeral column?
 *
 * One work is not a programme, it is *the* programme — „01” against a single
 * line tells the reader nothing and only adds a column of gold. Two or more
 * works are an order, and then the numbers earn their place.
 */
export function isNumbered(works: Work[]): boolean {
  return works.length > 1;
}

const HU_MONTHS: Record<string, number> = {
  január: 1,
  február: 2,
  március: 3,
  április: 4,
  május: 5,
  június: 6,
  július: 7,
  augusztus: 8,
  szeptember: 9,
  október: 10,
  november: 11,
  december: 12,
};

export type ConcertDate = {
  /** `2026` when the string starts with a year. */
  year?: number;
  /** „november 27.” — the date as a reader says it, without the year. */
  text: string;
  /** `2026-11-27` for `<time datetime>`; null when the string is unusable. */
  iso?: string;
};

/**
 * Reads the S3 date field (`2026. november 27.`).
 *
 * The year is separated out because the archive prints it once per run, at
 * display size, opposite the date — so the date text itself must not repeat
 * it, and the machine value must still be complete.
 */
export function readConcertDate(date: string): ConcertDate {
  const raw = date.trim();
  const match = raw.match(/^(\d{4})\.\s*(.+)$/);
  const year = match ? Number(match[1]) : undefined;
  const text = (match ? match[2] : raw).trim();

  const dayMatch = text.match(/^(\p{L}+)\s+(\d{1,2})\.?$/u);
  const month = dayMatch ? HU_MONTHS[dayMatch[1].toLowerCase()] : undefined;
  const day = dayMatch ? Number(dayMatch[2]) : undefined;
  const iso =
    year && month && day
      ? `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
      : undefined;

  return { year, text, iso };
}

export type ProgrammeRun = { year: number; concerts: Concert[] };

/**
 * Groups concerts into year runs, preserving the order the S3 file gives
 * (newest first). The year is a chapter mark printed once per run, so the
 * grouping — not the entry — decides where it appears.
 */
export function groupByYear(concerts: Concert[]): ProgrammeRun[] {
  const runs: ProgrammeRun[] = [];
  for (const concert of concerts) {
    const year = readConcertDate(concert.date).year ?? 0;
    const last = runs[runs.length - 1];
    if (last && last.year === year) {
      last.concerts.push(concert);
    } else {
      runs.push({ year, concerts: [concert] });
    }
  }
  return runs;
}

/** „24 hangverseny · 44 mű” — the record counted, for the running head. */
export function programmeTotals(concerts: Concert[]): { concerts: number; works: number } {
  return {
    concerts: concerts.length,
    works: concerts.reduce((sum, concert) => sum + programmeOf(concert).length, 0),
  };
}

/** „2022–2026”, or a single year when the record covers one. */
export function yearSpan(concerts: Concert[]): string | null {
  const years = concerts
    .map((concert) => readConcertDate(concert.date).year)
    .filter((year): year is number => typeof year === "number");
  if (years.length === 0) return null;
  const min = Math.min(...years);
  const max = Math.max(...years);
  return min === max ? String(min) : `${min}–${max}`;
}
