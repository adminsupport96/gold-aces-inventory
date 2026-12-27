import type { OcrLine } from "./client";
import { checkOrcrValue, type OrcrField, type OrcrKind } from "./fields";
import { lettersOff, mendLabels, valueNear } from "./labels";

// The car details of an OR or CR, found in the OCR lines by their printed labels. One description per known layout; a layout this does not
// know gives no values, and the person types them (Docs/OCR_READER_DESIGN.md). A person checks every value before it counts, so this fills
// what it can and marks what it is unsure of: a value read with confidence below 0.90, one that does not fit its format, or one given to two details.

export type OrcrLayout = "cr_old" | "or_ltms" | "unknown";
export interface OrcrReading { layout: OrcrLayout; values: Partial<Record<OrcrField, string>>; unsure: OrcrField[] }

const SURE = 0.9;
// rough shapes, only to choose the line that holds a value; the real check is checkOrcrValue
const numberish = (v: string) => /^\d[\d\s.-]{4,}$/.test(v);
const plateish = (v: string) => { const s = v.replace(/[\s-]/g, ""); return /^[A-Z0-9]{5,8}$/i.test(s) && /[A-Z]/i.test(s) && /\d/.test(s); };
const codeish = (v: string) => { const s = v.replace(/[\s-]/g, ""); return /^[A-Z0-9]{5,22}$/i.test(s) && /[A-Z]/i.test(s) && /\d/.test(s); };
const yearish = (v: string) => /^(19|20)\d\d$/.test(v.trim());
const wordish = (v: string) => /[A-Z]/i.test(v) && !/[()]/.test(v);
const nameish = (v: string) => /^[A-ZÑ][A-ZÑ .,'-]+$/i.test(v.trim());
const dateish = (v: string) => /\b\d{1,2}\/\d{1,2}\/\d{4}\b/.test(v);
// an address may hold brackets ("CEBU CITY (CAPITAL)", 19 Dec 2026), but a printed hint starts with one ("(No. Street, Barangay...)")
const addressish = (v: string) => /[A-Z]/i.test(v) && !/^\s*\(/.test(v);
const officeish = (v: string) => wordish(v) && /\b(OFFICE|CENTER|CENTRE|UNIT|REGION|NCR)\b/i.test(v); // MARIKINA DISTRICT OFFICE, LTO REGION 7 REGISTRATION UNIT, NCR

interface Spec { labels: string[]; fits: (v: string) => boolean }
interface Layout { kind: OrcrKind; is: (text: string) => boolean; fields: Partial<Record<OrcrField, Spec>>; labelWords: string[] }

const LAYOUTS: Record<Exclude<OrcrLayout, "unknown">, Layout> = {
  // the CR on LTO Form No. 3, the boxes in a grid (MV FILE NO., PLATE NO., ENGINE NO., CHASSIS NO., ...), and the LTMS CR that replaced it, labels over
  // values (MAKE/BRAND, COLOR, TYPE OF FUEL, CLASSIFICATION...: tests/fixtures/ocr/cr-ltms.json, 5 Dec 2026)
  cr_old: {
    kind: "cr",
    is: (t) => t.includes("CERTIFICATE OF REGISTRATION") && t.includes("CHASSIS"),
    fields: {
      // the LTMS CR prints "CR No. 0100000001" (CR alone left "No. 0100000001") and "FILE NO", the old one "CR" over "No." and "MV FILE NO."
      documentNumber: { labels: ["CR NO", "CR"], fits: numberish },
      fileNo: { labels: ["MV FILE NO", "FILE NO"], fits: numberish },
      plate: { labels: ["PLATE NO"], fits: plateish },
      motorNo: { labels: ["ENGINE NO", "MOTOR NO"], fits: codeish },
      chassisNo: { labels: ["CHASSIS NO"], fits: codeish },
      make: { labels: ["MAKE/BRAND", "MAKE"], fits: wordish },
      color: { labels: ["COLOR", "COLOUR"], fits: wordish },
      series: { labels: ["SERIES"], fits: (v) => wordish(v) && v.trim().length > 1 },
      yearModel: { labels: ["YEAR MODEL"], fits: yearish },
      bodyType: { labels: ["BODY TYPE", "BODYTYPE"], fits: wordish },
      fuel: { labels: ["FUEL"], fits: wordish },
      ownerName: { labels: ["COMPLETE OWNERS NAME", "COMPLETE OWNER'S NAME", "OWNERS NAME", "OWNER'S NAME"], fits: nameish },
      ownerAddress: { labels: ["OWNER'S ADDRESS", "OWNERS ADDRESS", "COMPLETE ADDRESS"], fits: addressish }, // often on two lines: the person completes it
      lender: { labels: ["ENCUMBERED TO"], fits: nameish },
    },
    labelWords: ["MV FILE NO", "PLATE NO", "ENGINE NO", "MOTOR NO", "CHASSIS NO", "PISTON DISPLACEMENT", "CYLINDERS", "FUEL", "DENOMINATION", "BODY TYPE", "BODYTYPE", "BODY NO",
      "YEAR MODEL", "MAKE", "SERIES", "GROSS WT", "NET WT", "SHIPPING WT", "NET CAPACITY", "OWNERS NAME", "OWNER'S NAME", "ENCUMBERED TO", "DETAILS", "O.R", "DATE", "AMT",
      "CR", "SIGNATURE", "CERTIFICATE", "REGISTRATION", "FIELD OFFICE",
      // the LTMS CR's own labels: a label is never taken as a value (TYPE OF FUEL once read "CLASSIFICATION", its neighbour)
      "MAKE/BRAND", "BRAND", "COLOR", "COLOUR", "TYPE OF FUEL", "CLASSIFICATION", "VEHICLE TYPE", "VEHICLE CATEGORY", "PASSENGER CAPACITY", "FILE NO", "GROSS WEIGHT", "NET WEIGHT",
      "MAX POWER", "OWNER'S ADDRESS", "REMARKS", "AMOUNT", "O.R. NO", "O.R. DATE"],
  },
  // the LTMS Official Receipt: "OFFICIAL RECEIPT 0760-...", "RECEIVED FROM", then "PAYMENT DETAILS" with Plate No:, File No:, Color:, ...
  or_ltms: {
    kind: "or",
    is: (t) => t.includes("OFFICIAL RECEIPT") && t.includes("PAYMENT DETAILS"),
    fields: {
      documentNumber: { labels: ["OFFICIAL RECEIPT"], fits: numberish },
      documentDate: { labels: ["DATE"], fits: dateish },
      plate: { labels: ["PLATE NO"], fits: plateish },
      fileNo: { labels: ["FILE NO"], fits: numberish },
      vehicleType: { labels: ["VEHICLE TYPE"], fits: wordish },
      fuel: { labels: ["FUEL TYPE"], fits: wordish },
      color: { labels: ["COLOR", "COLOUR"], fits: wordish },
      yearModel: { labels: ["YEAR MODEL"], fits: yearish },
      ownerName: { labels: ["RECEIVED FROM"], fits: nameish },
    },
    labelWords: ["OFFICIAL RECEIPT", "RECEIVED FROM", "ADDRESS", "TIN", "LTO CLIENT ID", "PAYMENT DETAILS", "BREAKDOWN OF PAYMENT", "TRANSACTION NO", "PLATE NO", "FILE NO",
      "CLASSIFICATION", "VEHICLE TYPE", "FUEL TYPE", "AIRCON TYPE", "COLOR", "COLOUR", "YEAR MODEL", "DATE", "FIELD OFFICE", "OFFICE CODE", "TOTAL AMOUNT PAID", "AMOUNT IN WORDS",
      "MODE OF PAYMENT", "LOCATION", "CASHIER", "POS MACHINE", "PHP", "MVUC"],
  },
};

/** MM/DD/YYYY (the LTO's way) as YYYY-MM-DD. */
function isoDate(v: string): string | null {
  const m = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(v);
  return m ? `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : null;
}

/** The OR's "This payment is valid until 05/2027 ...": the first day of that month, as the AI reader gave it. */
function validUntil(lines: OcrLine[]): { value: string; score: number } | null {
  const i = lines.findIndex((l) => /VALID UNTIL/i.test(l.text));
  if (i < 0) return null;
  const near = lines.slice(i, i + 3);
  const m = /VALID UNTIL\s+(\d{1,2})\/(\d{4})/i.exec(near.map((l) => l.text).join(" "));
  return m ? { value: `${m[2]}-${m[1].padStart(2, "0")}-01`, score: Math.min(...near.slice(0, 2).map((l) => l.score)) } : null;
}

/** The "Field Office" at the top of the CR (the OR's is where it was last renewed, never the car's office: 26 Dec 2026). The OCR often glues it to its value ("Field OfficeLTO REGION 7 REGISTRATION UNIT") or misreads
 *  the label ("Freid Office ..."), so the label is any F-word of 4 or 5 letters before OFFICE; a label alone takes the value beside it.
 *  NCR printed against its label loses its N ("Field Office CR"). `asRead`: the lines before mendLabels, which takes "Field OfficeNCR" for the label alone. */
function fieldOffice(asRead: OcrLine[], lines: OcrLine[], labelWords: string[]): { value: string; score: number } | null {
  for (const l of asRead) {
    const m = /\bF[A-Z]{3,4}\s*OFFICE\s*:?\s*(.*)$/i.exec(l.text);
    if (m && /^[^A-Z0-9]*N?CR[^A-Z0-9]*$/i.test(m[1])) return { value: "NCR", score: l.score };
    if (m && officeish(m[1])) return { value: m[1].trim(), score: l.score };
  }
  return valueNear(lines, ["FIELD OFFICE"], officeish, labelWords);
}

/** The number of a CR on LTO Form No. 3, eight digits, a dash and one more, often read together with the DATE beside it ("No. 12345678= O DATE:").
 *  Another count of digits means a stamp or a smudge was read as one, or hid one: `odd`. */
function oldCrNumber(lines: OcrLine[]): { value: string; score: number; odd: boolean } | null {
  for (const l of lines) {
    const m = /^(?:CR\s*)?(?:NO\.?\s*)?(\d[\d ,.]{5,12})\s*[=~–—-]+\s*([\dO])(?!\d)/i.exec(l.text.trim());
    const digits = m?.[1].replace(/\D/g, "") ?? "";
    if (m && digits.length >= 6) return { value: `${digits}-${m[2].toUpperCase() === "O" ? "0" : m[2]}`, score: l.score, odd: digits.length !== 8 };
  }
  return null;
}

const MAKES = ["TOYOTA", "HONDA", "MITSUBISHI", "NISSAN", "FORD", "HYUNDAI", "KIA", "SUZUKI", "ISUZU", "MAZDA", "CHEVROLET", "SUBARU", "GEELY", "CHERY", "MG", "BYD", "GAC", "FOTON", "JAC", "JETOUR",
  "CHANGAN", "HAVAL", "GWM", "MAXUS", "BAIC", "DONGFENG", "BMW", "MERCEDES-BENZ", "MERCEDES BENZ", "AUDI", "VOLKSWAGEN", "VOLVO", "LEXUS", "PEUGEOT", "PORSCHE", "JEEP", "DODGE", "CHRYSLER", "RAM", "GMC", "SSANGYONG",
  "LAND ROVER", "JAGUAR", "MINI", "TESLA", "HINO", "DAIHATSU", "DAEWOO", "INFINITI", "CADILLAC", "LINCOLN", "HUMMER"];
/** The make with a letter of a stamp or a misread one put right (HONDAS is HONDA); null when it is no make we know. */
function knownMake(raw: string): string | null {
  const v = raw.toUpperCase().trim();
  return MAKES.find((m) => m === v) ?? MAKES.find((m) => m.length > 4 && lettersOff(v, m) === 1) ?? null;
}

const plain = (v: string) => v.normalize("NFD").replace(/[\u0300-\u0302\u0304-\u036f]/g, "").normalize("NFC"); // ÇITÝ is CITY; the Ñ stays

export function readOrcr(kind: OrcrKind, read: OcrLine[]): OrcrReading {
  let lines = read.map((l) => ({ ...l, text: plain(l.text) }));
  const all = lines.map((l) => l.text.toUpperCase()).join(" ");
  const name = (Object.keys(LAYOUTS) as (keyof typeof LAYOUTS)[]).find((k) => LAYOUTS[k].kind === kind && LAYOUTS[k].is(all));
  if (!name) return { layout: "unknown", values: {}, unsure: [] };
  const layout = LAYOUTS[name];
  const asRead = lines;
  lines = mendLabels(lines, layout.labelWords);
  const values: OrcrReading["values"] = {};
  const unsure: OrcrField[] = [];
  const put = (field: OrcrField, found: { value: string; score: number } | null) => {
    if (!found) return;
    const raw = field === "documentDate" ? isoDate(found.value) ?? found.value : found.value;
    const checked = checkOrcrValue(field, raw);
    values[field] = checked.ok ? checked.value : raw.replace(/\s+/g, " ").trim().toUpperCase();
    if (!checked.ok || found.score < SURE) unsure.push(field);
  };
  for (const [field, spec] of Object.entries(layout.fields) as [OrcrField, Spec][]) put(field, valueNear(lines, spec.labels, spec.fits, layout.labelWords, kind === "cr"));
  if (kind === "cr") {
    put("fieldOffice", fieldOffice(asRead, lines, layout.labelWords));
    const number = oldCrNumber(lines);
    if (number) { put("documentNumber", number); if (number.odd) unsure.push("documentNumber"); }
    const make = values.make && knownMake(values.make);
    if (make) values.make = make; else if (values.make && !unsure.includes("make")) unsure.push("make");
  }
  if (kind === "or") put("validUntil", validUntil(lines));
  // one line given to two details (the chassis number also as the engine number, 2026-12-03): at least one is wrong, so both are marked
  const fields = Object.keys(values) as OrcrField[];
  for (const f of fields) if (!unsure.includes(f) && fields.some((g) => g !== f && values[g] === values[f])) unsure.push(f);
  return { layout: name, values, unsure };
}
