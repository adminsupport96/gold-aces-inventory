import { dateOf } from "@/lib/docsbible/normalize";

// The seller's ID on Add a car (the owner, 21 Dec 2026): Philippine primary IDs only, or Others typed by hand. Its photo is read (OCR, no AI)
// for the type, the number and the expiry; a person checks the boxes. Pure: the route reads the photo, the form shows the boxes.

export const OTHER_ID = "Others";

/** `expires`: the card has an expiry date to type. `no`: the number as printed. `words`: what the card says, to know the type.
 *  `monthFirst`: its dates are printed MM/DD/YYYY (the PRC card's VALID UNTIL 05/05/2027). */
export const SELLER_IDS: { name: string; expires: boolean; no: RegExp | null; words: RegExp; monthFirst?: true }[] = [
  { name: "PhilSys ID / ePhilID", expires: false, no: /\b\d{4}[- ]\d{4}[- ]\d{4}[- ]\d{4}\b/, words: /PAMBANSANG\s+PAGKAKAKILANLAN|PHILIPPINE\s+IDENTIFICATION|PHILSYS|PHILID/ },
  { name: "Passport", expires: true, no: /\b[A-Z]\d{7}[A-Z]\b|\b[A-Z]{2}\d{7}\b/, words: /PASAPORTE|PASSPORT/ },
  { name: "Driver's license", expires: true, no: /\b[A-Z]\d{2}-\d{2}-\d{6}\b/, words: /DRIVER'?S\s+LICEN[SC]E|LAND\s+TRANSPORTATION\s+OFFICE/ },
  { name: "UMID", expires: false, no: /\b\d{4}-\d{7}-\d\b/, words: /UNIFIED\s+MULTI|\bUMID\b/ },
  { name: "SSS Digitized ID", expires: false, no: /\b\d{2}-\d{7}-\d\b/, words: /SOCIAL\s+SECURITY\s+SYSTEM/ },
  { name: "PRC card", expires: true, no: /\b\d{7}\b/, words: /PROFESSIONAL\s+REGULATION/, monthFirst: true },
  { name: "Seaman's Book", expires: true, no: null, words: /SEAFARER|SEAMAN|MARITIME\s+INDUSTRY/ },
  // shortcut: numbers of the three below not known yet (21 Dec 2026), add them from the owner's samples in samples/ids/
  { name: "Voter's ID", expires: false, no: null, words: /COMMISSION\s+ON\s+ELECTIONS|COMELEC|VOTER/ },
  { name: "Alien ID (ACR I-Card)", expires: true, no: null, words: /BUREAU\s+OF\s+IMMIGRATION|ALIEN\s+CERTIFICATE|ACR\s*I-?CARD/ },
  { name: "Postal ID", expires: true, no: null, words: /PHLPOST|POSTAL\s+(?:IDENTITY|ID\b|CORPORATION)/ },
];

/** The listed ID of that name, whatever its case (the seller's form saves it in capitals). */
export const listedId = (type: string) => SELLER_IDS.find((i) => i.name.toUpperCase() === type.trim().toUpperCase()) ?? null;
/** Whether the chosen ID has an expiry date (Others: maybe, so the box shows). */
export const idExpires = (type: string) => listedId(type)?.expires ?? type !== "";

export interface SellerIdReading { idType: string | null; idNo: string | null; expiry: string | null; /** the holder's name as printed */ name: string | null; /** the holder's address as printed (license, PhilSys) */ address: string | null; /** glare hides part of the name: retake the photo */ nameCut: boolean;
  /** null: the CR's owner is not known, or the name is cut */ nameMatches: boolean | null }

const MON = "JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC|JANUARY|FEBRUARY|MARCH|APRIL|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER";
/** Every date printed on the card, as YYYY-MM-DD: 2030/01/31, JANUARY 31, 2030, 31 JAN 2030; 01/31/2030 only on a `monthFirst` card
 *  (elsewhere it reads both ways). */
export function datesIn(text: string, monthFirst = false): string[] {
  const found: string[] = [];
  if (monthFirst) for (const m of text.matchAll(/\b(\d{1,2})\/(\d{1,2})\/((?:19|20)\d{2})\b/g)) found.push(`${m[3]}-${m[1]}-${m[2]}`);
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

const LABEL = /NAME|APELYIDO|PANGALAN|GITNANG/;
/** The holder's name: the line under a name label ("Last Name, First Name, Middle Name", or the three labels of PhilSys, PRC and the passport),
 *  as LAST, GIVEN MIDDLE. `cut`: the one-line name's label is cut short ("Last Name. Firs"), so glare is over the name: it is not given. */
export function nameIn(lines: string[]): { name: string | null; cut: boolean } {
  const part: Partial<Record<"whole" | "last" | "given" | "middle", string>> = {};
  let cut = false;
  lines.forEach((line, i) => {
    const label = line.toUpperCase(), next = (lines[i + 1] ?? "").trim().toUpperCase();
    if (!LABEL.test(label) || LABEL.test(next) || !/^[A-ZÑ][A-ZÑ .,'-]+$/.test(next)) return;
    const whole = (label.match(/LAST|FIRST|MIDDLE/g)?.length ?? 0) >= 2 || /LAST\s*NAME\s*[.,]|FULL|^\s*NAME/.test(label);
    if (whole && /LAST/.test(label) && !/MIDDLE\s*NAME/.test(label)) cut = true;
    const kind = whole ? "whole" : /MIDDLE|GITNANG/.test(label) ? "middle" : /LAST|SURNAME|APELYIDO/.test(label) ? "last" : "given";
    part[kind] ??= next.replace(/\s+/g, " ");
  });
  if (cut) return { name: null, cut };
  return { name: part.whole ?? (part.last ? [`${part.last},`, part.given, part.middle].filter(Boolean).join(" ") : null), cut };
}

/** The holder's address: the line under "Address" ("Tirahan/Address"), and the next one when it goes on with a comma ("(OPON), CEBU, 6015").
 *  Values are printed in capitals, labels are not: a line with small letters ends it. */
export function addressIn(lines: string[]): string | null {
  const i = lines.findIndex((l) => /ADDRESS|TIRAHAN/i.test(l));
  const value = (l: string | undefined) => !!l && l === l.toUpperCase() && /[A-Z]{3}/.test(l) && !l.includes(":"); // not the next label ("TEL. NO.: -")
  if (i < 0 || !value(lines[i + 1])) return null;
  const more = value(lines[i + 2]) && lines[i + 2].includes(",") ? ` ${lines[i + 2].trim()}` : "";
  return `${lines[i + 1].trim()}${more}`.replace(/\s+/g, " ").slice(0, 300);
}

/** What the ID's text says: its number, its expiry (the latest date on a card that expires), its holder's name and whether that is the CR's
 *  owner. `type`: the ID chosen before the photo; without it (or under Others) the card's words say which it is. */
export function readSellerId(lines: string[], crOwner = "", type = ""): SellerIdReading {
  const text = lines.join("\n").toUpperCase();
  const id = listedId(type) ?? (type.trim() ? null : SELLER_IDS.find((i) => i.words.test(text)) ?? null);
  const idNo = id?.no?.exec(text)?.[0] ?? null;
  const expiry = idExpires(id?.name ?? type) ? datesIn(text, id?.monthFirst).sort().at(-1) ?? null : null;
  const { name, cut } = nameIn(lines);
  return { idType: id?.name ?? null, idNo, expiry, name, address: addressIn(lines), nameCut: cut, nameMatches: crOwner.trim() && !cut ? nameOnCard(text, crOwner) : null };
}
