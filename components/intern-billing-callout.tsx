"use client";

import { useState } from "react";

/**
 * Számlázási adatok — admin-only callout at the bottom of the intern hub.
 *
 * The copy button exists because these lines are pasted into invoices and
 * contract forms over and over; the clipboard text is the plain block, one
 * field per line, no markup. Labels are kept in the copied text too, so the
 * recipient never has to guess which number is which.
 */

const FIELDS: { label: string; value: string }[] = [
  { label: "születési idő", value: "2003. 02. 12." },
  { label: "székhely", value: "1133 Budapest, Garam u. 23. I./9." },
  { label: "adószám", value: "90416576-1-41" },
  { label: "ny. sz.", value: "59606316" },
  { label: "számlaszám", value: "11773133-00872032" },
  { label: "közösségi adószám", value: "HU90416576" },
];

const COPY_TEXT = [
  "Dénes András Szilveszter",
  "egyéni vállalkozó, AAM",
  ...FIELDS.map((f) => `${f.label}: ${f.value}`),
].join("\n");

export default function InternBillingCallout() {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(COPY_TEXT);
    } catch {
      // Older Safari / non-secure context: fall back to a hidden textarea.
      const area = document.createElement("textarea");
      area.value = COPY_TEXT;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      document.body.removeChild(area);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="relative mt-6 rounded-xl border border-primary/25 bg-primary/5 px-4 py-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <p className="font-display text-sm font-semibold text-neutral-100">Számlázási adatok</p>
        <button
          type="button"
          onClick={copy}
          className="-mt-1 shrink-0 rounded-lg border border-primary/40 px-2.5 py-1 text-[11px] font-semibold text-primary transition-colors hover:bg-primary/10"
          aria-label="Számlázási adatok másolása"
        >
          {copied ? "Kimásolva" : "Másolás"}
        </button>
      </div>
      <p className="text-sm font-semibold text-neutral-100">Dénes András Szilveszter</p>
      <p className="mb-3 text-xs text-neutral-400">egyéni vállalkozó, AAM</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs md:grid-cols-[auto_1fr_auto_1fr] md:gap-x-6">
        {FIELDS.map((field) => (
          <div key={field.label} className="contents">
            <dt className="text-ink-muted">{field.label}</dt>
            <dd className="font-mono text-neutral-200">{field.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
