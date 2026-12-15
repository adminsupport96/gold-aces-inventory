import { carRowOf } from "@/lib/cars/from-db";
import { parseMoney, type CarRow } from "@/lib/cars/model";
import { checkMileage } from "@/lib/cars/standards";
import { parseStatus } from "@/lib/inventory/remarks";
import { normalizePlate } from "@/lib/rules/plate";

// The price list sheet's rows in and out (pure code; the calls are in sheet.ts).
// PRICELIST tab: A ready (1 = can be sold), B YM, C MAKE (brand and model), D COLOR, E MILEAGE, F TRANS, G PRICE, H CONDUCTION, I PLATE #,
// J TARGET, K SALE, L ORIGIN, M Date arrived, N REMARKS, O LOCATION; body-type heading rows in A, B or C ("SEDAN/HATCHBACK", "C R O S S O V E R & S U V", "VAN").
// New units tab: A Date Arrived, B Units, C YM, D MAKE, E COLOR, F ODO (thousand km), G TRANS, H CONDUCTION, I PLATE #, J FUEL, K ORIGIN,
// L OWNER, M REMARKS, N w/ spare key; O (COMPLETE DOCS?) is filled by the sheet's own formula and never written.

export const NEW_UNIT_COLUMNS = 14;

const t = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
/** The sheet writes prices in thousands (490 = ₱490,000). */
const pesos = (v: string | undefined) => { const n = parseMoney(v); return n === null ? null : n < 100_000 ? n * 1000 : n; };
/** "C R O S S O V E R      &      S U V" → "CROSSOVER & SUV"; ordinary headings stay as they are. */
const heading = (s: string) => s.trim().split(/\s{2,}/).map((w) => (/^(\S )+\S$/.test(w) ? w.replace(/ /g, "") : w)).join(" ");

/**
 * The price list tab as Car Inventory rows. What the sheet does not hold (fuel, bank, OR expiry, papers, spare key, the link to the car's
 * documents) comes from the app's own row of the same plate. Sold cars of the app that are not on the sheet stay, for reference.
 */
export function sheetCars(values: string[][], today: string, own: CarRow[]): CarRow[] {
  const head = values[0] ?? [];
  if (t(head[2]).toUpperCase() !== "MAKE" || !/^PLATE/i.test(t(head[8]))) throw new Error("The PRICELIST tab's columns moved: the app expects MAKE in column C and PLATE # in column I.");
  const mine = new Map(own.map((c) => [c.plate, c]));
  const cars: CarRow[] = [];
  let group = "";
  for (const r of values.slice(1)) {
    const plate = normalizePlate(r[8] || r[7]);
    if (plate.length < 4) {
      // a body-type heading: a word in A, B or C ("VAN" is in C) and no car details beside it
      const word = [r[0], r[1], r[2]].find((v) => t(v) && !/^\d+$/.test(t(v)));
      if (word && r.slice(3, 14).every((v) => !t(v))) group = heading(word);
      continue;
    }
    const remarks = t(r[13]);
    // not ready to sell (A = 0) and not reserved or sold: being worked on (TO POST, POSTED FOR REPAIR, FOR PAINTING...)
    const repair = t(r[0]) === "0" && !parseStatus(remarks) ? "FOR REPAIR" : "";
    const [brand, ...model] = t(r[2]).toUpperCase().split(" "); // shortcut: the first word is the brand; two-word brands (LAND ROVER) split wrong, fine for the list's filter
    const km = checkMileage(r[4]);
    const price = pesos(r[6]), sale = pesos(r[10]);
    const car = carRowOf(
      { plate_no: plate, body_group: group || null, list_price: price, target_price: pesos(r[9]), reprice: sale !== null && price !== null && sale < price ? sale : null, retarget: null, or_expiry: null, papers_with: null, location: t(r[14]) || null, repair_status: repair, remarks },
      { plate_display: t(r[8] || r[7]), arrival_date: parseDate(r[12]), year_model: t(r[1]), make: brand, model_variant: model.join(" "), color: t(r[3]), mileage: km.ok && km.value ? km.value : t(r[4]), trans: t(r[5]), fuel: null, encumbrance: null, spare_key: null, body_type: null, or_expiry: null, in_stock: true },
      today,
    );
    const app = mine.get(plate);
    if (app) Object.assign(car, { unitId: app.unitId, fuel: app.fuel, encumbrance: app.encumbrance, orExp: app.orExp, docsCode: app.docsCode, spareKey: app.spareKey, agreedPrice: app.agreedPrice });
    cars.push(car);
  }
  const listed = new Set(cars.map((c) => c.plate));
  return [...cars, ...own.filter((c) => c.availability === "sold" && !listed.has(c.plate))];
}

/** 12/4/2026 (month first, as the sheet shows it) → 2026-12-04. Null when it is not a clear date ("10/04/20206"). */
function parseDate(v: string | undefined): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t(v));
  if (!m) return null;
  const d = new Date(Date.UTC(+m[3], +m[1] - 1, +m[2]));
  return d.getUTCDate() === +m[2] && +m[3] >= 2000 && +m[3] <= 2100 ? d.toISOString().slice(0, 10) : null;
}

/** The row number of a one-row range the sheet answered ("'2026 NEW UNITS'!A893:N893" → 893). Null when it is not one row. */
export function rowOfRange(range: string | undefined): number | null {
  const m = /!A(\d+):N(\d+)$/.exec(range ?? "");
  return m && m[1] === m[2] ? Number(m[1]) : null;
}

/** A cell a person could have typed: one starting with = + - @ is kept as text, never run as a formula. */
const cell = (v: unknown) => { const s = t(v); return /^[=+\-@]/.test(s) ? `'${s}` : s; };

/** The car saved by Add a car (its checked fields) as a row of the new units tab, A to N. ORIGIN is left for the staff. */
export function newUnitRow(plate: string, f: Record<string, string | null | undefined>): string[] {
  const [y, m, d] = t(f.arrival_date).split("-");
  const km = Number(t(f.mileage).replace(/\D/g, ""));
  const spare = f.spare_key === "W/SPAREKEY" ? "yes" : f.spare_key === "W/O SPAREKEY" ? "no" : "";
  return [
    y && m && d ? `${m}/${d}/${y}` : "", "1", f.year_model, [f.make, f.model_variant].map(t).filter(Boolean).join(" "), f.color,
    km ? String(Math.max(1, Math.round(km / 1000))) : "", f.trans === "CVT" ? "AT" : f.trans, f.cs_no, normalizePlate(plate), f.fuel, "", f.reg_owner_name, f.encumbrance, spare,
  ].map(cell);
}

/** The new units tab's headings A to N, to show the row before it is sent. */
export const NEW_UNIT_HEADINGS = ["Date Arrived", "Units", "YM", "MAKE", "COLOR", "ODO", "TRANS", "CONDUCTION", "PLATE #", "FUEL", "ORIGIN", "OWNER", "REMARKS", "w/ spare key"];

/** The sheet row (1-based) holding this plate in column I, or null. */
export function plateRow(columnI: string[][], plate: string): number | null {
  const key = normalizePlate(plate);
  const i = columnI.findIndex((r) => !!r[0]?.trim() && normalizePlate(r[0]) === key);
  return i < 0 ? null : i + 1;
}

/** Why a car may not go to the sheet yet, or null: it has an OR or CR checked by a person, none waiting, and no warning left on them. */
export function sheetBlocker(orcr: { checked: boolean; waiting: boolean; warned: boolean }[]): string | null {
  if (!orcr.length) return "Add the car's OR and CR first.";
  if (orcr.some((f) => f.waiting)) return "An OR or CR photo is still waiting to be read or checked.";
  if (!orcr.some((f) => f.checked)) return "Check the OR or CR first.";
  if (orcr.some((f) => f.warned)) return "Settle the warnings on the OR and CR first (use the paper's value, or keep Car Inventory's).";
  return null;
}
