import { cleanDetails, EMPTY_DETAILS, type UnitDetails } from "./details";

// The About the car form (Save the details). The stored answers are yes/no, a number 1–30, or free text. The electric-car boxes
// (ev_type and the four chargers) were removed on 21 Dec 2026: sent ones are skipped, and what is saved stays as it is.
// A blank part is the same as leaving the box out: it is not a clear. An unknown word is refused, not stored as "not answered".

export const ABOUT_FIELDS = [
  "spare_key", "casa_maintained", "casa_when", "casa_where", "battery_when", "bought_from",
  "owner_no", "note",
] as const;
export type AboutField = (typeof ABOUT_FIELDS)[number];

const YN_FIELDS = ["spare_key", "casa_maintained"] as const;
const TEXT_MAX: Partial<Record<AboutField, number>> = { casa_when: 60, casa_where: 100, battery_when: 60, bought_from: 120, note: 300 };

/** What the bot sent, in the form's own words (yes/no, text). */
export interface AboutPatch {
  spareKey?: "yes" | "no";
  casaMaintained?: "yes" | "no";
  casaWhen?: string;
  casaWhere?: string;
  batteryWhen?: string;
  boughtFrom?: string;
  ownerNo?: string;
  note?: string;
}

const PATCH_KEY: Record<AboutField, keyof AboutPatch> = {
  spare_key: "spareKey", casa_maintained: "casaMaintained", casa_when: "casaWhen", casa_where: "casaWhere", battery_when: "batteryWhen",
  bought_from: "boughtFrom", owner_no: "ownerNo", note: "note",
};

const yn = (raw: string): "yes" | "no" | null => {
  const k = raw.trim().toLowerCase();
  if (k === "yes" || k === "y") return "yes";
  if (k === "no" || k === "n") return "no";
  return null;
};

const owner = (raw: string): string | null => {
  if (!/^\d+$/.test(raw.trim())) return null;
  const n = Number(raw.trim());
  return Number.isInteger(n) && n >= 1 && n <= 30 ? String(n) : null;
};

/**
 * The About the car parts that were sent. A missing or blank part is left out (it does not clear the box).
 * A value the form would not offer is an error naming that field.
 */
export function parseAboutFields(raw: Record<string, string | undefined>): { ok: true; patch: AboutPatch; written: AboutField[] } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const patch: AboutPatch = {};
  const written: AboutField[] = [];
  for (const name of ABOUT_FIELDS) {
    const value = raw[name]?.trim() ?? "";
    if (!value) continue;
    if ((YN_FIELDS as readonly string[]).includes(name)) {
      const v = yn(value);
      if (!v) errors[name] = `${name} must be yes or no.`;
      else (patch as Record<string, string>)[PATCH_KEY[name]] = v;
    } else if (name === "owner_no") {
      const v = owner(value);
      if (!v) errors[name] = "owner_no must be a whole number from 1 to 30 (1 is the first owner).";
      else patch.ownerNo = v;
    } else {
      const max = TEXT_MAX[name] ?? 120;
      if (value.length > max) errors[name] = `${name} is too long (${max} characters at most).`;
      else (patch as Record<string, string>)[PATCH_KEY[name]] = value;
    }
    if (!errors[name]) written.push(name);
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, patch, written };
}

/**
 * The form's answers after this request: what is already saved, with only the sent boxes replaced.
 * Passed to saveDetails, which writes every box, so an omitted box must already be the saved answer or it would be cleared.
 */
export function mergeAbout(existing: UnitDetails, patch: AboutPatch): UnitDetails {
  return cleanDetails({
    ...existing,
    spareKey: patch.spareKey ?? existing.spareKey,
    casaMaintained: patch.casaMaintained ?? existing.casaMaintained,
    casaWhen: patch.casaWhen ?? existing.casaWhen,
    casaWhere: patch.casaWhere ?? existing.casaWhere,
    batteryWhen: patch.batteryWhen ?? existing.batteryWhen,
    boughtFrom: patch.boughtFrom ?? existing.boughtFrom,
    ownerNo: patch.ownerNo ?? existing.ownerNo,
    note: patch.note ?? existing.note,
  });
}

export { EMPTY_DETAILS };
