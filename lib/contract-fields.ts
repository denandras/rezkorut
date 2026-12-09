/**
 * Contract data fields ("Adatok szerződéshez").
 *
 * PROVISIONAL field list — the source document (2026-04-15 adatok szerződéshez)
 * has not been read into the repo yet. Everything is stored as jsonb, so when
 * the document lands, changing this array is the whole migration: values that
 * are no longer listed stay in the JSON untouched.
 *
 * `required` drives the admin fill-status marker (hiányos / kitöltve) and the
 * CSV export order. Never invent a value for a missing field — an empty string
 * means "not given", which is exactly what a contract pack has to show.
 */

export type ContractFieldType = "text" | "date" | "tel" | "email";

export interface ContractField {
  key: string;
  label: string;
  type: ContractFieldType;
  required?: boolean;
  placeholder?: string;
  /** Render full width (addresses, notes). */
  wide?: boolean;
}

export const CONTRACT_FIELDS: ContractField[] = [
  { key: "nev", label: "Teljes név", type: "text", required: true, placeholder: "Ahogy a személyin szerepel" },
  { key: "szuletesi_nev", label: "Születési név", type: "text", required: true },
  { key: "anyja_neve", label: "Anyja neve", type: "text", required: true },
  { key: "szuletesi_hely", label: "Születési hely", type: "text", required: true },
  { key: "szuletesi_ido", label: "Születési idő", type: "date", required: true },
  { key: "allampolgarsag", label: "Állampolgárság", type: "text", placeholder: "magyar" },
  { key: "cipo_meret", label: "Cipőméret", type: "text", placeholder: "42" },
  { key: "adoazonosito", label: "Adóazonosító jel", type: "text", required: true, placeholder: "8 123456 1 23" },
  { key: "okmany_szam", label: "Személyi igazolvány száma", type: "text" },
  { key: "lakcim", label: "Lakcím", type: "text", required: true, wide: true, placeholder: "1234 Város, Utca neve 12." },
  { key: "telefon", label: "Telefonszám", type: "tel", required: true, placeholder: "+36 30 123 4567" },
  { key: "email", label: "E-mail", type: "email", required: true, wide: true },
  { key: "bankszamlaszam", label: "Bankszámlaszám", type: "text", required: true, placeholder: "12345678-12345678-12345678" },
  { key: "bank_tulajdonos", label: "Számlatulajdonos neve", type: "text" },
  { key: "megjegyzes", label: "Megjegyzés", type: "text", wide: true },
];

export const REQUIRED_CONTRACT_KEYS = CONTRACT_FIELDS.filter((f) => f.required).map((f) => f.key);

export type ContractData = Record<string, string>;

/** Fields still missing (trimmed, empty = missing). */
export function missingContractFields(data: ContractData | null | undefined): string[] {
  if (!data) return [...REQUIRED_CONTRACT_KEYS];
  return REQUIRED_CONTRACT_KEYS.filter((key) => !String(data[key] ?? "").trim());
}

/** True when every required field has a value. */
export function isContractComplete(data: ContractData | null | undefined): boolean {
  return missingContractFields(data).length === 0;
}

/** Keep only known keys, as trimmed strings — never store arbitrary jsonb. */
export function normalizeContractData(input: unknown): ContractData {
  const out: ContractData = {};
  if (!input || typeof input !== "object") return out;
  for (const field of CONTRACT_FIELDS) {
    const value = (input as Record<string, unknown>)[field.key];
    if (typeof value === "string") out[field.key] = value.trim().slice(0, 500);
  }
  return out;
}
