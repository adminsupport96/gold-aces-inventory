import { dateOf } from "@/lib/docsbible/normalize";

// The seller's ID on Add a car (the owner, 21 Dec 2026): Philippine primary IDs only, or Others typed by hand. Its photo is read (OCR, no AI)
// for the type, the number and the expiry; a person checks the boxes. Pure: the route reads the photo, the form shows the boxes.

export const OTHER_ID = "Others";

/** `expires`: the card has an expiry date to type. `no`: the number as printed. `words`: what the card says, to know the type. */
export const SELLER_IDS: { name: string; expires: boolean; no: RegExp | null; words: RegExp }[] = [
  { name: "PhilSys ID / ePhilID", expires: false, no: /\b\d{4}[- ]\d{4}[- ]\d{4}[- ]\d{4}\b/, words: /PAMBANSANG\s+PAGKAKAKILANLAN|PHILIPPINE\s+IDENTIFICATION|PHILSYS|PHILID/ },
  { name: "Passport", expires: true, no: /\b[A-Z]\d{7}[A-Z]\b|\b[A-Z]{2}\d{7}\b/, words: /PASAPORTE|PASSPORT/ },
  { name: "Driver's license", expires: true, no: /\b[A-Z]\d{2}-\d{2}-\d{6}\b/, words: /DRIVER'?S\s+LICEN[SC]E|LAND\s+TRANSPORTATION\s+OFFICE/ },
  { name: "UMID", expires: false, no: /\b\d{4}-\d{7}-\d\b/, words: /UNIFIED\s+MULTI|\bUMID\b/ },
  { name: "SSS Digitized ID", expires: false, no: /\b\d{2}-\d{7}-\d\b/, words: /SOCIAL\s+SECURITY\s+SYSTEM/ },
  { name: "PRC card", expires: true, no: /\b\d{7}\b/, words: /PROFESSIONAL\s+REGULATION/ },
  { name: "Seaman's Book", expires: true, no: null, words: /SEAFARER|SEAMAN|MARITIME\s+INDUSTRY/ },
];

/** Whether the chosen ID has an expiry date (Others: maybe, so the box shows). */
export const idExpires = (type: string) => SELLER_IDS.find((i) => i.name === type)?.expires ?? type !== "";

export interface SellerIdReading { idType: string | null; idNo: string | null; expiry: string | null; /** null: the CR's owner is not known */ nameMatches: boolean | null }

const MON = "JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC|JANUARY|FEBRUARY|MARCH|APRIL|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER";
/** Every date printed on the card, as YYYY-MM-DD: 2030/01/31, JANUARY 31, 2030, 31 JAN 2030. A day/month/year in figures is skipped (it reads both ways). */
export function datesIn(text: string): string[] {
  const found: string[] = [];
  for (const m of text.matchAll(/\b((?:19|20)\d{2})[/.-](\d{1,2})[/.-](\d{1,2})\b/g)) found.push(`${m[1]}-${m[2]}-${m[3]}`);
  for (const m of text.matchAll(new RegExp(`\\b(${MON})\\.?\\s+(\\d{1,2}),?\\s+((?:19|20)\\d{2})\\b`, "g"))) found.push(`${m[1]} ${m[2]}, ${m[3]}`);
  for (const m of text.matchAll(new RegExp(`\\b(\\d{1,2})\\s+(${MON})\\.?(?:/\\w+)?\\s+((?:19|20)\\d{2})\\b`, "g"))) found.push(`${m[1]} ${m[2]} ${m[3]}`);
  return found.map((d) => dateOf(d).value).filter((d): d is string => !!d);
}

/** Every word of the CR's owner (two letters or more) is printed on the ID. */
export function nameOnCard(text: string, owner: string): boolean {
  const words = owner.toUpperCase().split(/[^A-ZÑ]+/).filter((w) => w.length >= 2);
  const card = ` ${text.toUpperCase().replace(/[^A-ZÑ]+/g, " ")} `;
  return words.length > 0 && words.every((w) => card.includes(` ${w} `));
}

/** What the ID's text says: its type, its number, its expiry (the latest date on a card that expires), and whether the CR's owner is named. */
export function readSellerId(lines: string[], crOwner = ""): SellerIdReading {
  const text = lines.join("\n").toUpperCase();
  const id = SELLER_IDS.find((i) => i.words.test(text)) ?? null;
  const idNo = id?.no?.exec(text)?.[0] ?? null;
  const expiry = id?.expires ? datesIn(text).sort().at(-1) ?? null : null;
  return { idType: id?.name ?? null, idNo, expiry, nameMatches: crOwner.trim() ? nameOnCard(text, crOwner) : null };
}
