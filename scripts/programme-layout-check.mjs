// The /esemenyek programme archive: the layout rules that must not regress.
//
// Run against a dev server (npm run dev) or production:
//   node scripts/programme-layout-check.mjs                     # localhost:3000
//   node scripts/programme-layout-check.mjs https://www.rezkorut.hu
//
// What it proves, straight from the rendered HTML (no browser needed):
//   a) no entry carries a minimum height — a concert with an empty programme is
//      exactly as tall as its content, not as tall as a seven-work evening;
//   b) an entry with a single work prints no numeral — „01” against one line is
//      noise — while an entry with two or more does;
//   c) the year is printed once per run, not once per entry;
//   d) the running head is derived from the data (concert and work counts), so
//      it cannot drift from the list below it.
//
// Exit 1 on any failure; the messages name the entry, so a regression is one
// line of output away from its cause.

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const url = `${base}/esemenyek`;

const html = await (await fetch(url)).text();
if (!html.includes("data-programme-row")) {
  console.error(`[programme] ${url} has no programme rows — is the page the archive?`);
  process.exit(1);
}

/** Each <article data-programme-row …> … </article>, non-greedy, no nesting inside. */
const articles = html.match(/<article[^>]*data-programme-row[\s\S]*?<\/article>/g) ?? [];
if (articles.length === 0) {
  console.error("[programme] no entries found");
  process.exit(1);
}

const failures = [];
const numeralSpan = /class="[^"]*text-\[10\.5px\][^"]*tabular-nums[^"]*"/;

const titleOf = (article) => {
  const match = article.match(/<h3[^>]*>([\s\S]*?)<\/h3>/);
  return (match?.[1] ?? "?").replace(/<[^>]+>/g, "").trim().slice(0, 48);
};

const worksOf = (article) => {
  const list = article.match(/<ol[^>]*aria-label="Műsor"[^>]*>([\s\S]*?)<\/ol>/);
  if (!list) return [];
  return list[1].match(/<li[\s\S]*?<\/li>/g) ?? [];
};

for (const article of articles) {
  const title = titleOf(article);
  const opening = article.match(/<article([^>]*)>/)?.[1] ?? "";

  // a) no min-height utilities on the entry's own class or the row's ancestors
  if (/\b(?:md:)?min-h-/.test(opening)) {
    failures.push(`a) ${title}: entry carries a min-height utility`);
  }
  for (const row of article.match(/<li[^>]*>/g) ?? []) {
    if (/\b(?:md:)?min-h-/.test(row)) {
      failures.push(`a) ${title}: a work row carries a min-height utility`);
    }
  }

  // b) numerals exactly when there is an order to follow
  const works = worksOf(article);
  const numbered = works.filter((work) => numeralSpan.test(work)).length;
  if (works.length > 1 && numbered !== works.length) {
    failures.push(`b) ${title}: ${works.length} works but ${numbered} numerals`);
  }
  if (works.length === 1 && numbered !== 0) {
    failures.push(`b) ${title}: single work still carries a numeral`);
  }
}

// c) the year appears once per year run, never once per entry
// The year mark carries its own value in data-year-mark, so this check does not
// break when the type scale changes (it did once, and a check that silently
// matches nothing is worse than no check).
const years = [...html.matchAll(/data-year-mark="(\d{4})"/g)].map((m) => m[1]);
const distinctYears = new Set(years);
if (years.length === 0) {
  failures.push("c) no year mark found — the run headings are missing");
} else if (years.length !== distinctYears.size) {
  failures.push(`c) year printed ${years.length}× for ${distinctYears.size} runs (${[...distinctYears].join(", ")})`);
}

// d) the running head counts the entries and the works it renders
// React separates adjacent text nodes with <!-- --> comments, so the counts and
// their labels are only adjacent once those are stripped.
const head = html.replace(/<!--[\s\S]*?-->/g, "").match(/(\d+) hangverseny · (\d+) mű/);
if (!head) {
  failures.push("d) running head is missing its derived counts");
} else {
  const totalWorks = articles.reduce((sum, article) => sum + worksOf(article).length, 0);
  if (Number(head[1]) !== articles.length) {
    failures.push(`d) running head says ${head[1]} hangverseny, page renders ${articles.length}`);
  }
  if (Number(head[2]) !== totalWorks) {
    failures.push(`d) running head says ${head[2]} mű, page renders ${totalWorks}`);
  }
}

if (failures.length > 0) {
  console.error(`[programme] ${failures.length} failure(s) on ${url}`);
  for (const failure of failures) console.error(`  ${failure}`);
  process.exit(1);
}

console.log(
  `[programme] OK — ${articles.length} entries, ${years.length} year runs (${[...distinctYears].join(", ")}), ` +
    `${articles.reduce((sum, article) => sum + worksOf(article).length, 0)} works, no min-heights, numerals only where earned.`,
);
