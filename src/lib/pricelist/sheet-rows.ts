import { carRowOf } from "@/lib/cars/from-db";
import { FIELD_NAME } from "@/lib/cars/sections";
import { parseMoney, type CarRow } from "@/lib/cars/model";
import { checkMileage } from "@/lib/cars/standards";
import { stateFromStockNote, type StockState } from "@/lib/cars/state";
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

/** What the sheets say of one car now: its PRICELIST row (REMARKS and A), or that it is on the sold units sheet instead. */
export interface SheetStatus { /** it has a PRICELIST row */ listed: boolean; /** REMARKS as typed */ remarks: string; state: StockState; who: string | null; on: string | null; makeType: string; year: string; color: string }
export const isFree = (s: SheetStatus | undefined): boolean => !!s?.listed && s.state !== "Reserved" && s.state !== "Sold";

/** The sheets decide a car's status (23 Dec 2026), so a car put back on PRICELIST is for sale again with nothing pressed in the app.
 *  `sold`: the sold units sheet's status by plate, cancelled rows left out (soldSince). A plate on neither is not in the map. */
export function sheetStatusMap(values: string[][], sold: Map<string, string>, today: string): Map<string, SheetStatus> {
  const out = new Map<string, SheetStatus>();
  for (const [plate, status] of sold) if (status === "SOLD" || status === "RESERVATION") out.set(plate, { listed: false, remarks: "", state: status === "SOLD" ? "Sold" : "Reserved", who: null, on: null, makeType: "", year: "", color: "" });
  for (const r of values.slice(1)) {
    const plate = normalizePlate(r[8] || r[7]);
    if (plate.length < 4) continue;
    const s = stateFromStockNote(t(r[13]), t(r[0]) === "0" ? "FOR REPAIR" : null, today), was = out.get(plate);
    if (was?.listed && !isFree(was)) continue; // on PRICELIST twice: the row that says reserved or sold counts
    out.set(plate, { listed: true, remarks: t(r[13]), state: s.state ?? "Onhand", who: s.who, on: s.on, makeType: t(r[2]).toUpperCase(), year: t(r[1]), color: t(r[3]) });
  }
  return out;
}

/** 12/4/2026 (month first, as the sheet shows it) → 2026-12-04. Null when it is not a clear date ("10/04/20206"). */
function parseDate(v: string | undefined): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t(v));
  if (!m) return null;
  const d = new Date(Date.UTC(+m[3], +m[1] - 1, +m[2]));
  return d.getUTCDate() === +m[2] && +m[3] >= 2000 && +m[3] <= 2100 ? d.toISOString().slice(0, 10) : null;
}

/** A cell a person could have typed: one starting with = + - @ is kept as text, never run as a formula. */
const cell = (v: unknown) => { const s = t(v); return /^[=+\-@]/.test(s) ? `'${s}` : s; };

/** The fuel as the new units tab's dropdown says it (GAS, DIESEL, HYBRID, EV), and back. */
const FUEL_TO_SHEET: Record<string, string> = { "GAS - HYBRID": "HYBRID", "PH EV": "HYBRID", ELECTRIC: "EV" };
const FUEL_FROM_SHEET: Record<string, string> = { HYBRID: "GAS - HYBRID", EV: "ELECTRIC", GASOLINE: "GAS" };
const ORDINAL = ["", "1ST", "2ND", "3RD"];
/** ORIGIN: the owner order and the LTO office, as the staff write it ("1ST/CEBU", "2ND/MANDAUE"). */
export function originOf(ownerNo: unknown, office: unknown): string {
  const n = Number(ownerNo);
  const order = n >= 1 ? ORDINAL[n] ?? `${n}TH` : "";
  return [order, t(office).toUpperCase()].filter(Boolean).join("/");
}

/** A car record's details in the new units tab's words, A to N, as plain text (the 2027 masterfile takes them too: src/lib/bible/rows.ts). */
export function unitCells(plate: string, f: Record<string, string | number | null | undefined>): string[] {
  const [y, m, d] = t(f.arrival_date).split("-");
  const km = Number(t(f.mileage).replace(/\D/g, ""));
  const spare = f.spare_key === "W/SPAREKEY" ? "yes" : f.spare_key === "W/O SPAREKEY" ? "no" : "";
  const fuel = t(f.fuel).toUpperCase();
  return [
    y && m && d ? `${m}/${d}/${y}` : "", "1", f.year_model, [f.make, f.model_variant].map(t).filter(Boolean).join(" "), f.color,
    km ? String(Math.max(1, Math.round(km / 1000))) : "", f.trans === "CVT" ? "AT" : f.trans, f.cs_no, normalizePlate(String(plate)), FUEL_TO_SHEET[fuel] ?? fuel,
    originOf(f.owner_no, f.mo_file), f.reg_owner_name, f.encumbrance, spare,
  ].map(t);
}
/** The car saved by Add a car (its record) as a row of the new units tab, A to N. */
export const newUnitRow = (plate: string, f: Record<string, string | number | null | undefined>): string[] => unitCells(plate, f).map(cell);

export { PRICELIST_SECTION } from "@/lib/cars/sheet-view";
const sectionKey = (s: string) => heading(s).toUpperCase().replace(/[^A-Z0-9]/g, "");

/** The car saved by Add a car as a PRICELIST row, A to N: ready (1), YM, MAKE, COLOR, MILEAGE, TRANS, PRICE (blank: New cars to price), CONDUCTION,
 *  PLATE #, TARGET and SALE (blank), ORIGIN, Date arrived, REMARKS (blank). */
export function priceListRow(plate: string, f: Record<string, string | number | null | undefined>): string[] {
  const [y, m, d] = t(f.arrival_date).split("-");
  const km = Number(t(f.mileage).replace(/\D/g, ""));
  return [
    "1", t(f.year_model).slice(-2), [f.make, f.model_variant].map(t).filter(Boolean).join(" "), f.color, km ? `${Math.max(1, Math.round(km / 1000))}TKM` : "",
    f.trans === "CVT" ? "AT" : f.trans, "", f.cs_no, normalizePlate(String(plate)), "", "", originOf(f.owner_no, f.mo_file), y && m && d ? `${m}/${d}/${y}` : "", "",
  ].map(cell);
}

/**
 * Where a new car goes on PRICELIST (the 1-based row to insert at): in its section (`section`, a PRICELIST_SECTION heading), before the first
 * car of an older year model, or of the same year whose MAKE comes later A to Z; else under the section's last car. Null: no such heading.
 */
export function priceListSlot(values: string[][], section: string, year: string, make: string): number | null {
  const want = sectionKey(section), yy = Number(t(year).slice(-2)), name = t(make).toUpperCase();
  const start = values.findIndex((r, i) => i > 0 && normalizePlate(r[8] || r[7]).length < 4 && [r[0], r[1], r[2]].some((v) => t(v) && !/^\d+$/.test(t(v)) && sectionKey(t(v)) === want));
  if (start < 0) return null;
  let i = start + 1;
  for (; i < values.length; i++) {
    const r = values[i] ?? [];
    if (normalizePlate(r[8] || r[7]).length < 4) break; // the next heading, a blank row or the count: the section ends
    const ry = Number(t(r[1]).slice(-2));
    if (ry < yy || (ry === yy && t(r[2]).toUpperCase() > name)) break;
  }
  return i + 1;
}

/** The first empty row under everything in A to N (1-based): below the last car, week heading or note, so a blank row between weeks is never filled. */
export function nextEmptyRow(values: string[][]): number {
  let last = 0;
  values.forEach((r, i) => { if (r.slice(0, NEW_UNIT_COLUMNS).some((c) => t(c))) last = i + 1; });
  return last + 1;
}

/** A car of the new units tab, with the details Add a car can start from, and its cells that are not in the tab's format. */
export interface SheetUnit { tab: string; row: number; plate: string; arrived: string | null; name: string; color: string; owner: string; origin: string; remarks: string; details: Record<string, string>; problems: SheetProblem[];
  /** column P, DOCS CHECK: FOR CHECKING (the app's), VALIDATED or TRANSFERRED (the owner's dropdown; upper case, "" when blank) */
  docsCheck: string }
/** A cell of the new units tab not in its column's format: the app does not take its value and warns the docs officer. */
export interface SheetProblem { tab: string; cell: string; heading: string; value: string; expected: string }

/** The new units tab's format, per column, as the staff type it (16 Dec 2026). A blank cell is fine (not typed yet). `keys`: the car record's
 *  details the cell gives, left out while the cell is not in the format. */
const FORMAT: { i: number; keys: string[]; ok: (v: string) => boolean; expected: string }[] = [
  { i: 0, keys: ["arrival_date"], ok: (v) => parseDate(v) !== null, expected: "a date, month first: 12/04/2026" },
  { i: 2, keys: ["year_model"], ok: (v) => /^\d{1,2}(\s|$)/.test(v), expected: "the year's last two digits: 19" },
  { i: 5, keys: ["mileage"], ok: (v) => /^\d{1,3}(\.\d+)?$/.test(v) || /^\d[\d,]*\s*KMS?$/i.test(v), expected: "thousands of km: 62 for 62,000 km (600KMS under a thousand)" },
  { i: 6, keys: ["trans"], ok: (v) => /^(AT|MT|CVT)$/i.test(v), expected: "AT or MT" },
  { i: 9, keys: ["fuel"], ok: (v) => /^(GAS|GASOLINE|DIESEL|HYBRID|EV)$/i.test(v), expected: "GAS, DIESEL, HYBRID or EV" },
  { i: 10, keys: ["owner_no", "mo_file"], ok: (v) => /^\d(ST|ND|RD|TH)(\/\S.*)?$/i.test(v), expected: "owner order / LTO office: 1ST/CEBU, or the owner order alone: 2ND" }, // the order alone is what the app writes when the LTO office is not known (19 Dec 2026)
  { i: 13, keys: ["spare_key"], ok: (v) => /^(YES|NO|TO FOLLOW)\b/i.test(v), expected: "YES, NO or TO FOLLOW" },
];

/** The cars of the new units tab (rows with a plate in column I; the week headings and the header are skipped). */
export function sheetUnits(values: string[][], tab = ""): SheetUnit[] {
  const out: SheetUnit[] = [];
  values.forEach((r, i) => {
    const plate = normalizePlate(t(r[8]));
    if (!/^[A-Z0-9]{5,8}$/.test(plate) || /PLATE/i.test(t(r[8]))) return;
    // the staff's marks for a row that is not a car: typed twice (DUPLICATE ENTRY), or put in but never bought (UNIT NOT BOUGHT-NA INPUT, 21 Dec 2026)
    if (r.some((c) => /DUPLICATE\s+ENTRY|NOT\s+BOUGHT/i.test(t(c)))) return;
    const arrived = parseDate(r[0]);
    const name = t(r[3]).toUpperCase(), [make = "", ...rest] = name.split(" ");
    const odo = Number(t(r[5]).replace(/[^\d.]/g, "")) / (/KM/i.test(t(r[5])) ? 1000 : 1); // ODO is in thousands, unless the cell says KM ("600KMS")
    const [order = "", ...office] = t(r[10]).toUpperCase().split("/");
    const ownerNo = /^(\d)(ST|ND|RD|TH)$/.exec(order)?.[1] ?? "";
    const fuel = t(r[9]).toUpperCase(), spare = t(r[13]).toLowerCase();
    const details: Record<string, string> = {
      arrival_date: arrived ?? "", year_model: /^\d{1,2}\b/.exec(t(r[2]))?.[0].padStart(2, "0") ?? t(r[2]), make, model_variant: rest.join(" "), color: t(r[4]).toUpperCase(),
      mileage: odo ? String(Math.round(odo * 1000)) : "", trans: t(r[6]).toUpperCase(), cs_no: t(r[7]).toUpperCase(), fuel: FUEL_FROM_SHEET[fuel] ?? fuel,
      owner_no: ownerNo, mo_file: ownerNo ? office.join("/") : t(r[10]).toUpperCase(), reg_owner_name: t(r[11]).toUpperCase(),
      spare_key: spare.startsWith("yes") ? "W/SPAREKEY" : spare === "no" ? "W/O SPAREKEY" : "",
    };
    const problems = FORMAT.filter((f) => t(r[f.i]) && !f.ok(t(r[f.i]))).map((f) => {
      for (const k of f.keys) delete details[k];
      return { tab, cell: `${"ABCDEFGHIJKLMN"[f.i]}${i + 1}`, heading: NEW_UNIT_HEADINGS[f.i], value: t(r[f.i]), expected: f.expected };
    });
    out.push({ tab, row: i + 1, plate, arrived, name, color: t(r[4]), owner: t(r[11]), origin: t(r[10]), remarks: t(r[12]), docsCheck: t(r[DOCS_CHECK_COLUMN]).toUpperCase(), details: Object.fromEntries(Object.entries(details).filter(([, v]) => v)), problems });
  });
  return out;
}

/** A car's PRICELIST row (its last one) as the same details, read by the new units tab's own rules; null when it is not on PRICELIST. */
export function priceListDetails(values: string[][], plate: string): Record<string, string> | null {
  const key = normalizePlate(plate), r = values.slice(1).filter((x) => normalizePlate(x[8] || x[7]) === key).at(-1);
  if (!r) return null;
  const km = checkMileage(r[4]);
  return sheetUnits([[r[12], "", r[1], r[2], r[3], (km.ok && km.value) || "", r[5], r[7], key, "", r[11]]])[0]?.details ?? {};
}

/** The new units tab's headings A to N, to show the row before it is sent. */
export const NEW_UNIT_HEADINGS = ["Date Arrived", "Units", "YM", "MAKE", "COLOR", "ODO", "TRANS", "CONDUCTION", "PLATE #", "FUEL", "ORIGIN", "OWNER", "REMARKS", "w/ spare key"];


/** Why a car may not go to the sheet yet, or null: it has an OR or CR checked by a person and none waiting. A warning on them holds
 *  nothing back (23 Dec 2026): the docs officer checks every new row, and the warning stays on the car's page. */
export function sheetBlocker(orcr: { checked: boolean; waiting: boolean }[]): string | null {
  if (!orcr.length) return "Add the car's OR and CR first.";
  if (orcr.some((f) => f.waiting)) return "An OR or CR photo is still waiting to be read or checked.";
  if (!orcr.some((f) => f.checked)) return "Check the OR or CR first.";
  return null;
}

// ---------------- New cars to price: the PRICELIST rows with no price, and the one cell a first price goes into ----------------

/** A car on PRICELIST with no PRICE (G) and no SALE (K): it waits on New cars to price. Sold ones (remarks) are left out. */
export interface UnpricedRow { row: number; plate: string; plateDisplay: string; year: string; name: string; color: string; mileage: string; arrived: string | null }

export function unpricedRows(values: string[][]): UnpricedRow[] {
  return values.slice(1).flatMap((r, i) => {
    const plate = normalizePlate(r[8] || r[7]);
    if (plate.length < 4 || t(r[6]) || t(r[10]) || parseStatus(t(r[13]))?.status === "Sold") return [];
    return [{ row: i + 2, plate, plateDisplay: t(r[8] || r[7]), year: t(r[1]), name: t(r[2]).toUpperCase(), color: t(r[3]), mileage: t(r[4]), arrived: parseDate(r[12]) }];
  });
}

/** What a first price may write: PRICE (G) of the plate's one row, and TARGET (J) only when it is empty. Every reason not to write is an error. */
export function firstPriceCells(values: string[][], plate: string): { row: number; targetFree: boolean } {
  const head = (values[0] ?? []).map((c) => t(c).toUpperCase());
  if (head[6] !== "PRICE" || head[9] !== "TARGET" || !/^PLATE/.test(head[8] ?? "")) throw new Error("PRICELIST's columns moved (the app expects PRICE in G, PLATE # in I, TARGET in J): nothing was written. Price it in the sheet.");
  const key = normalizePlate(plate);
  const rows = values.map((r, i) => ({ r, row: i + 1 })).filter(({ r, row }) => row > 1 && normalizePlate(r[8] || r[7]) === key);
  if (rows.length === 0) throw new Error(`${key} is not on PRICELIST any more: nothing was written.`);
  if (rows.length > 1) throw new Error(`${key} is on PRICELIST ${rows.length} times (rows ${rows.map((x) => x.row).join(", ")}): nothing was written. Fix the sheet first.`);
  const { r, row } = rows[0];
  if (t(r[6]) || t(r[10])) throw new Error(`${key} already has a price on PRICELIST (row ${row}): nothing was written.`);
  return { row, targetFree: !t(r[9]) };
}

/** The PRICELIST row whose REMARKS cell (N) holds the car's status ("RESERVED - MAFI 12/19"): the one row of the plate, columns checked first. */
export function remarksRow(values: string[][], plate: string): number {
  const head = (values[0] ?? []).map((c) => t(c).toUpperCase());
  if (!/^PLATE/.test(head[8] ?? "") || !/^REMARKS/.test(head[13] ?? "")) throw new Error("PRICELIST's columns moved (the app expects PLATE # in I and REMARKS in N): nothing was written. Change it in the sheet.");
  const key = normalizePlate(plate);
  const rows = values.map((r, i) => ({ r, row: i + 1 })).filter(({ r, row }) => row > 1 && normalizePlate(r[8] || r[7]) === key);
  if (rows.length === 0) throw new Error(`${key} is not on PRICELIST: nothing was written.`);
  if (rows.length > 1) throw new Error(`${key} is on PRICELIST ${rows.length} times (rows ${rows.map((x) => x.row).join(", ")}): nothing was written. Fix the sheet first.`);
  return rows[0].row;
}

/** Pesos as PRICELIST writes them: in thousands (458,000 → "458", 1,150,500 → "1150.5"). */
export const inThousands = (pesos: number) => String(Math.round(pesos) / 1000);

// ---------------- the mirror: the new units tab is the truth for the details it has columns for (16 Dec 2026) ----------------

/** The car record's columns the new units tab owns: the sheet changes them, the app shows them (and refuses to change them for a car on the sheet).
 *  The plate is the key that joins the two, never copied. */
export const SHEET_OWNED = ["arrival_date", "make", "mileage", "trans", "cs_no", "fuel", "owner_no", "mo_file", "spare_key"] as const;
/** Columns the sheet also has, but written as the papers say them (the deed prints them: "COROLLA ALTIS V 1.6L", not the sheet's "COROLLA 1.6 V";
 *  "BLACK", not "DIAMOND BLACK"). The sheet fills them while blank; after that a difference is a warning on the car's page (sheetDifferences). */
export const PAPER_NAMED = ["year_model", "model_variant", "color", "reg_owner_name"] as const;
export const isSheetOwned = (column: string) => (SHEET_OWNED as readonly string[]).includes(column);
const up = (v: unknown) => t(v).toUpperCase();
const km = (v: unknown) => Number(t(v).replace(/[^\d.]/g, "")) / 1000;
const fuelKey = (v: unknown) => FUEL_TO_SHEET[up(v)] ?? up(v);

/** What the car record must change to say what the sheet says. A blank cell on the sheet changes nothing (not typed yet); a difference only in
 *  how a value is written (CVT is AT on the sheet, 71,400 KM is 71 in thousands, HYBRID is GAS - HYBRID) is not a change; PAPER_NAMED columns are only filled. */
export function mirrorPatch(app: Record<string, unknown>, sheet: Record<string, string>): Record<string, string | number> {
  const patch: Record<string, string | number> = {};
  const has = (k: string) => !!t(sheet[k]);
  if (has("make") && up(app.make) !== up(sheet.make)) patch.make = up(sheet.make);
  if (has("mileage") && Math.abs(km(app.mileage) - km(sheet.mileage)) >= 1) patch.mileage = `${Math.round(km(sheet.mileage) * 1000).toLocaleString("en-US")} KM`;
  if (has("trans") && (up(app.trans) === "CVT" ? "AT" : up(app.trans)) !== up(sheet.trans)) patch.trans = up(sheet.trans);
  if (has("fuel") && fuelKey(app.fuel) !== fuelKey(sheet.fuel)) patch.fuel = up(sheet.fuel);
  if (has("owner_no") && String(app.owner_no ?? "") !== t(sheet.owner_no)) patch.owner_no = Number(sheet.owner_no);
  if (has("arrival_date") && t(app.arrival_date).slice(0, 10) !== t(sheet.arrival_date)) patch.arrival_date = t(sheet.arrival_date);
  for (const k of ["cs_no", "mo_file", "spare_key"] as const) if (has(k) && up(app[k]) !== up(sheet[k])) patch[k] = up(sheet[k]);
  for (const k of PAPER_NAMED) if (has(k) && !t(app[k])) patch[k] = up(sheet[k]);
  return patch;
}

/** Where the papers' wording and the sheet disagree, for the warning on the car's page: [label, the car record, the sheet]. */
export function sheetDifferences(app: Record<string, unknown>, sheet: Record<string, string>): [string, string, string][] {
  return PAPER_NAMED.filter((k) => t(sheet[k]) && t(app[k]) && up(app[k]) !== up(sheet[k])).map((k) => [FIELD_NAME[k], up(app[k]), up(sheet[k])]);
}

// ---------------- the year tabs: "2026 NEW UNITS", then "2027 NEW UNITS"... found by their name (16 Dec 2026) ----------------

/** The first year the app follows. Earlier tabs (2025 NEW UNITS) are left out: the sold units sheet has no sales from before, so their
 *  cars would all look unsold. */
export const FIRST_YEAR = 2026;
/** The new units tabs among the sheet's tab names, oldest first ("2026 NEW UNITS" → 2026). */
export function yearTabs(titles: string[]): { tab: string; year: number }[] {
  return titles.flatMap((tab) => { const m = /^\s*(\d{4})\s+NEW\s+UNITS\s*$/i.exec(tab); return m && +m[1] >= FIRST_YEAR ? [{ tab, year: +m[1] }] : []; }).sort((a, b) => a.year - b.year);
}
/** The new units tabs from before FIRST_YEAR ("2025 NEW UNITS"), oldest first. Read only to know that a car still in stock is on a tab; no car is made from them. */
export function olderYearTabs(titles: string[]): string[] {
  return titles.flatMap((tab) => { const m = /^\s*(\d{4})\s+NEW\s+UNITS\s*$/i.exec(tab); return m && +m[1] < FIRST_YEAR ? [{ tab, year: +m[1] }] : []; }).sort((a, b) => a.year - b.year).map((t) => t.tab);
}
/** The tab a new car goes on (by itself once its OR and CR are checked): this year's, or the newest one before it (a tab made early for next year waits for its year). */
export function writeTabOf(tabs: { tab: string; year: number }[], year: number): string | null {
  return [...tabs].reverse().find((t) => t.year <= year)?.tab ?? null;
}
/** The tab has the new units layout: a header row near the top with Date Arrived in A and PLATE # in I. */
/** Column P (index 15), DOCS CHECK (17 Dec 2026): the docs officer's check of a new unit's row. The app writes only FOR CHECKING, only into a blank P
 *  of a row that arrived from DOCS_CHECK_FROM on, and only on a tab whose P has a header (the owner adds it with its dropdown). */
export const DOCS_CHECK_COLUMN = 15;
export const DOCS_CHECK_FROM = "2026-12-17";
export const FOR_CHECKING = "FOR CHECKING";
export const docsHeader = (values: string[][]) => values.slice(0, 4).some((r) => /date\s*arrived/i.test(t(r[0])) && !!t(r[DOCS_CHECK_COLUMN]));
/** The new units the app marks FOR CHECKING (and tells the docs officer and the Marketing Manager about). */
export function forChecking(units: SheetUnit[], tabsWithHeader: Set<string>, sold: Map<string, string>): SheetUnit[] {
  return units.filter((u) => tabsWithHeader.has(u.tab) && !u.docsCheck && !!u.arrived && u.arrived >= DOCS_CHECK_FROM && sold.get(u.plate) !== "SOLD");
}
/** "To move to PRICELIST": every unit of the NEW UNITS tabs (its latest row) that is not SOLD on the sold units sheet and whose plate is not on
 *  PRICELIST (`listed`: normalized plates) and not marked TRANSFERRED, whether the docs officer has checked it or not; newest arrival first. */
export function toMove(units: SheetUnit[], sold: Map<string, string>, listed: Set<string>): SheetUnit[] {
  const latest = new Map(units.map((u) => [u.plate, u]));
  // sold or reserved on the sold units sheet (cancelled rows are not in the map): never asked for, whether or not it is still on PRICELIST
  // TRANSFERRED but not on PRICELIST: left without a sale (shipped to Manila or another display centre): ignored (owner, 18 Dec 2026)
  return [...latest.values()].filter((u) => !sold.has(u.plate) && !listed.has(u.plate) && u.docsCheck !== "TRANSFERRED")
    .sort((a, b) => (b.arrived ?? "").localeCompare(a.arrived ?? "") || b.row - a.row);
}
export const layoutOk = (values: string[][]) => values.slice(0, 4).some((r) => /date\s*arrived/i.test(t(r[0])) && /plate/i.test(t(r[8])));

/** At most this many cars are made in one go: more means something is off (the sold sheet lost its tabs, a tab was pasted twice). */
export const MAX_NEW_CARS = 30;
export interface AppCar { id: string; plate: string; sold: boolean; madeBySheet: boolean; hasWork: boolean }
/**
 * What the app does to follow the new units tabs. The sheet is the list of cars: a car on a tab, not SOLD on the sold units sheet and not in the
 * app is made (`create`), a SOLD one too when it arrived from DOCS_CHECK_FROM on (23 Dec 2026: sold within a day, its papers still have to be added), also one an Admin cleared (23 Dec 2026: only its rows' leaving the sheet takes a car out of the app). A car the app made
 * itself, with nothing on it yet (no photo, folder, sale or AR), leaves again when its plate is on no tab and not on PRICELIST (`listed`), or it is
 * SOLD and arrived before DOCS_CHECK_FROM (`remove`: a fixed typo, a deleted row). A car still in stock that is on no tab is never removed by itself: it is listed (`orphans`) for a person.
 */
export function planSheetCars(units: SheetUnit[], sold: Set<string>, app: AppCar[], listed: Set<string>, older: Set<string> = new Set()): { create: SheetUnit[]; remove: AppCar[]; orphans: AppCar[]; blocked: number } {
  const onSheet = new Map<string, SheetUnit>();
  for (const u of units) onSheet.set(u.plate, u); // the newest tab and the last row win
  const inApp = new Set(app.map((a) => a.plate));
  const soldAndOld = (plate: string) => sold.has(plate) && (onSheet.get(plate)?.arrived ?? "") < DOCS_CHECK_FROM;
  const create = [...onSheet.values()].filter((u) => !inApp.has(u.plate) && !soldAndOld(u.plate));
  // `older`: the plates on the tabs before 2026 (2025 NEW UNITS): on a tab too, but no car is made from there
  const onATab = (plate: string) => onSheet.has(plate) || older.has(plate);
  const remove = app.filter((a) => a.madeBySheet && !a.hasWork && ((!onATab(a.plate) && !listed.has(a.plate)) || soldAndOld(a.plate)));
  const orphans = app.filter((a) => !a.sold && !onATab(a.plate) && !remove.includes(a));
  return create.length > MAX_NEW_CARS ? { create: [], remove, orphans, blocked: create.length } : { create, remove, orphans, blocked: 0 };
}
