import { OcrUnavailable, readLines, type OcrLine } from "@/lib/docs/ocr/client";
import { readOrcr, type OrcrReading } from "@/lib/docs/ocr/orcr";
import type { OrcrKind } from "@/lib/docs/ocr/fields";
import { lookAgain } from "@/lib/docs/ocr/second-look";
import { type ScanKey } from "@/lib/cars/scan-keys";
import { dateOf } from "@/lib/docsbible/normalize";
import { checkBody, checkFuel, checkMileage, checkTrans, checkWords, checkYear, formatPlate, isStandardPlate } from "@/lib/cars/standards";

/** Boxes the staff are told about when the photo did not give them. The others are only filled when the paper has them. */
const EXPECTED: ScanKey[] = ["plate", "make", "model_variant", "year_model", "color"];

/** What a photo says about the car, before it goes through the form's standards. */
export interface ScanReply {
  legible: boolean; plate?: string | null; make_brand?: string | null; series?: string | null; year_model?: string | number | null; color?: string | null;
  body_type?: string | null; fuel?: string | null; odometer?: string | number | null; owner_name?: string | null; encumbered_to?: string | null;
  /** the OR's "valid until": the renewal date */
  valid_until?: string | null;
  /** the "Field Office" of the OR or CR (MARIKINA DISTRICT OFFICE) */
  field_office?: string | null;
}

/** The LTO office as the staff write it in the sheet's ORIGIN: the place alone (MARIKINA DISTRICT OFFICE → MARIKINA, TALISAY CITY EXTENSION
 *  OFFICE → TALISAY), a region's office as REG7 (LTO REGION 7 REGISTRATION UNIT). */
export function ltoOffice(raw: string | null | undefined): string {
  const up = String(raw ?? "").toUpperCase();
  const region = /\bREGION\s*(\d{1,2})\b/.exec(up);
  if (region) return `REG${region[1]}`;
  return up.replace(/[^A-ZÑ0-9 -]/g, " ").replace(/^\s*LTO\s+/, "")
    .replace(/\b((DISTRICT|EXTENSION|REGIONAL|LICENSING|REGISTRATION|NEW REGISTRATION|SATELLITE)\s+)*(OFFICE|CENTER|CENTRE)\b.*$/, "")
    .replace(/\s+CITY\s*$/, "").replace(/\s+/g, " ").trim();
}

/** `paper`: the photo's whole reading as an OR or CR, for the check on Add a car (18 Dec 2026); none when the reader does not know the layout. */
export interface CarScan { values: Partial<Record<ScanKey, string>>; unread: ScanKey[]; paper?: { kind: OrcrKind } & Pick<OrcrReading, "values" | "unsure"> }

const caps = (s: string) => s.trim().replace(/\s+/g, " ").toUpperCase();

/** The transmission written in the series, as the CR has no box for it ("CX-9 2.5 AWD AT", "VIOS 1.3 E M/T", "CITY 1.5 E CVT"). Null when it does not say. */
export function transOf(series: string | null | undefined): string | null {
  const s = ` ${String(series ?? "").toUpperCase()} `;
  if (/[^A-Z0-9]CVT[^A-Z0-9]/.test(s)) return "CVT";
  if (/[^A-Z0-9](AT|A\/T|AUTO|AUTOMATIC)[^A-Z0-9]/.test(s)) return "AT";
  if (/[^A-Z0-9](MT|M\/T|MANUAL)[^A-Z0-9]/.test(s)) return "MT";
  return null;
}

/** A reading turned into the values for the form's boxes, each one through the same standard as typing it (a value that does not fit is left out). */
export function scanToForm(r: ScanReply): CarScan {
  const values: Partial<Record<ScanKey, string>> = {};
  const plate = formatPlate(r.plate);
  if (isStandardPlate(plate)) values.plate = plate;
  const put = (k: ScanKey, raw: unknown, ok: boolean, text: string) => { if (ok && String(raw ?? "").trim()) values[k] = text; };
  put("make", r.make_brand, checkWords("brand", 40)(r.make_brand ?? "").ok, caps(r.make_brand ?? ""));
  put("model_variant", r.series, checkWords("make", 80)(r.series ?? "").ok, caps(r.series ?? ""));
  const year = String(r.year_model ?? "").replace(/\D/g, "");
  put("year_model", year, checkYear(year).ok, year);
  put("color", r.color, checkWords("color", 40)(r.color ?? "").ok, caps(r.color ?? ""));
  const body = checkBody(r.body_type ?? "");
  if (body.ok && body.value) values.body_type = body.value;
  const trans = checkTrans(transOf(r.series) ?? "");
  if (trans.ok && trans.value) values.trans = trans.value;
  const fuel = checkFuel(r.fuel ?? "");
  if (fuel.ok && fuel.value) values.fuel = fuel.value;
  const km = String(r.odometer ?? "").replace(/[^\d]/g, "");
  if (Number(km) >= 1000 && checkMileage(km).ok) values.mileage = km;
  if (r.owner_name?.trim()) values.reg_owner_name = caps(r.owner_name);
  const bank = r.encumbered_to?.trim();
  if (bank && !/^(none|n\s*[/|1il]?\s*a|-+)$/i.test(bank)) values.encumbrance = caps(bank); // N/A is often read "NIA" or "N1A"
  const renewal = dateOf(r.valid_until).value;
  if (renewal) values.or_expiry = renewal;
  const office = ltoOffice(r.field_office);
  if (office) values.mo_file = office;
  return { values, unread: EXPECTED.filter((k) => !values[k]) };
}

export class CarScanError extends Error {}

/** What an OR or CR photo says about the car, from the OCR lines (the same reader as the OR/CR check). Null: not an OR or CR the reader knows. */
export const replyOfLines = (lines: OcrLine[]): ScanReply | null => replyOf(readOrcr("cr", lines), readOrcr("or", lines));
function replyOf(cr: OrcrReading, or: OrcrReading): ScanReply | null {
  if (cr.layout === "unknown" && or.layout === "unknown") return null;
  const v = { ...or.values, ...cr.values }; // the CR's details win; the OR adds the colour
  return {
    legible: true, plate: v.plate ?? null, make_brand: v.make ?? null, series: v.series ?? null, year_model: v.yearModel ?? null, color: v.color ?? null,
    body_type: v.bodyType ?? null, fuel: v.fuel ?? null, odometer: null, owner_name: v.ownerName ?? null, encumbered_to: v.lender ?? null, valid_until: v.validUntil ?? null,
    field_office: v.fieldOffice ?? null,
  };
}

/**
 * Reads one photo of the OR or CR with the OCR service (no AI) and returns what it says about the car. Nothing is saved anywhere: not the
 * photo, not the reading; the person checks the boxes before saving the car. An MV Inquiry screen is not read yet: they type.
 */
export async function scanCarPhoto(image: { base64: string; mime: string }, lines: (image: { base64: string; mime: string }) => Promise<OcrLine[]> = (img) => readLines(img)): Promise<CarScan> {
  let got: OcrLine[];
  try { got = await lines(image); } catch (err) {
    if (err instanceof OcrUnavailable) throw new CarScanError("The photo reader is off just now. Type the details.");
    throw err;
  }
  const cr = await lookAgain(readOrcr("cr", got), image, lines), or = readOrcr("or", got);
  const reply = replyOf(cr, or);
  if (!reply) throw new CarScanError("This does not look like an OR or CR. Take it again with the whole paper in view, or type the details.");
  const known = cr.layout !== "unknown" ? { kind: "cr" as const, ...cr } : { kind: "or" as const, ...or };
  return { ...scanToForm(reply), paper: { kind: known.kind, values: known.values, unsure: known.unsure } };
}

/** A stand-in for local development and the browser tests (DOCS_FAKE_READER=1): decides from the file name. */
export function fakeScan(filename: string): ScanReply {
  if (/blurry/i.test(filename)) return { legible: false };
  return {
    legible: true, plate: "NBD2426", make_brand: "NISSAN", series: "TERRA 2.5L EL M", year_model: "2019", color: "FIERY RED", body_type: "SUV", fuel: "DIESEL",
    odometer: "0 km", owner_name: null, encumbered_to: "PHILIPPNE BUSINESS BANK",
  };
}
