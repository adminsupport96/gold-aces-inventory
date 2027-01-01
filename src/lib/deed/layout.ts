// The deed of absolute sale (motor vehicle), printed on Gold Aces' pre-printed long bond form (8.5 × 13 in, 612 × 1008 pt).
// Ported from the deed filler the owner's boss made (ga-doas.netlify.app, 15 Dec 2026): the same blanks, sizes, price in words and fit rules.
// Pure: the width of a text is given by the caller (pdf-lib's Times Bold when loaded, an estimate before).

export const PAGE = { width: 612, height: 1008 };
export const MIN_SIZE = 6.5;
const EXT_MIN = 8; // notary text keeps at least 8 pt before running past its blank

/** key: [x_left, x_right, baseline_y (from top), max_size, notary only: how far the text may run past the blank] */
export const FIELDS: Record<string, [number, number, number, number, number?]> = {
  place: [72.0, 218.4, 121.3, 10.7],
  vendor_name: [67.0, 281.5, 163.2, 10.7], vendor_address: [67.0, 463.4, 175.9, 10.7],
  vendee_name: [277.4, 488.9, 188.4, 10.7], vendee_address: [67.0, 463.4, 213.6, 10.7],
  make_type: [288.0, 433.4, 382.5, 10.7], motor_no: [288.0, 433.4, 397.2, 10.7],
  serial_no: [288.0, 433.4, 411.8, 10.7], color: [288.0, 433.4, 425.0, 10.7], plate_no: [288.0, 433.4, 437.7, 10.7],
  ack_name_1: [67.0, 215.5, 851.6, 9.0, 288.0], ack_cei_1: [292.5, 529.0, 851.6, 9.0, 566.0],
  // a co-owner goes in the room above the vendor's line, and above their row of the notary's part (28 Dec 2026)
  vendor2_name: [67.0, 281.5, 151.2, 10.7], ack_name_1b: [67.0, 215.5, 840.2, 9.0, 288.0], ack_cei_1b: [292.5, 529.0, 840.2, 9.0, 566.0],
  ack_name_2: [67.0, 215.5, 863.8, 9.0, 288.0], ack_cei_2: [292.5, 529.0, 863.8, 9.0, 566.0],
};
/** The price runs over two blanks: after "PESOS:", then the line below, each part centered on its blank (22 Dec 2026). */
const PRICE_LINES: [number, number, number][] = [[378.7, 542.6, 280.8], [72.0, 311.0, 294.7]];
const PRICE_MAX = 10.7;

/** What the person fills in. vendor = the registered owner (the Seller card), vendee = the buyer (from the sale, or blank on the open deed). */
export interface DeedInput {
  place: string; vendor_name: string; vendor_address: string; vendor_cei: string;
  vendee_name: string; vendee_address: string; vendee_cei: string; price: string;
  make_type: string; motor_no: string; serial_no: string; color: string; plate_no: string;
  /** the co-owner, when the car has two owners; left out otherwise, and then never counted as blank */
  vendor2_name?: string; vendor2_cei?: string;
  /** who signs for the company, when the seller is one; left out otherwise */
  vendor_rep?: string;
}
export const DEED_LABELS: Record<keyof DeedInput, string> = {
  place: "Place", vendor_name: "Seller name", vendor_address: "Seller address", vendor_cei: "Seller ID", vendee_name: "Buyer name", vendee_address: "Buyer address",
  vendor_rep: "Representative name", vendor2_name: "Co-owner name", vendor2_cei: "Co-owner ID", vendee_cei: "Buyer ID", price: "Price", make_type: "Make / Type", motor_no: "Motor No.", serial_no: "Serial No.", color: "Color", plate_no: "Plate No.",
};

const words = (...xs: (string | null | undefined)[]) => xs.map((x) => (x ?? "").trim()).filter(Boolean).join(" ");
/** The year as a deed says it: Car Inventory keeps two digits ("19"), the deed prints 2019. */
export function fullYear(yy: string | null | undefined, now = new Date()): string {
  const d = (yy ?? "").replace(/\D/g, "");
  if (d.length !== 2) return d;
  return `${Number(d) <= (now.getFullYear() % 100) + 1 ? "20" : "19"}${d}`;
}
/** The car's blanks, from its record (filled from its checked CR and OR); the engine and chassis typed on the sale when the record has none. */
export function deedCarLines(unit: Record<string, string | null | undefined>, plate: string, sale: { engineNo?: string | null; chassisNo?: string | null } = {}): Pick<DeedInput, "make_type" | "motor_no" | "serial_no" | "color" | "plate_no"> {
  const plain = (x: string) => x.replace(/[^A-Z0-9]/gi, "").toUpperCase(), name = words(unit.make, unit.model_variant), body = unit.body_type ?? "";
  return {
    make_type: words(fullYear(unit.year_model), name, name.split(/\s+/).some((w) => plain(w) === plain(body)) ? "" : body), // "MAZDA 3 SEDAN" already says it
    motor_no: unit.engine_no || sale.engineNo || "", serial_no: unit.chassis_no || sale.chassisNo || "", color: unit.color ?? "", plate_no: plate,
  };
}

const ONES = "ZERO ONE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINE TEN ELEVEN TWELVE THIRTEEN FOURTEEN FIFTEEN SIXTEEN SEVENTEEN EIGHTEEN NINETEEN".split(" ");
const TENS = "_ _ TWENTY THIRTY FORTY FIFTY SIXTY SEVENTY EIGHTY NINETY".split(" ");
function under1000(n: number): string {
  const o: string[] = [];
  if (n >= 100) { o.push(ONES[Math.floor(n / 100)], "HUNDRED"); n %= 100; }
  if (n >= 20) { o.push(TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : "")); n = 0; }
  if (n) o.push(ONES[n]);
  return o.join(" ");
}
/** 1250000.5 → "ONE MILLION TWO HUNDRED FIFTY THOUSAND PESOS AND 50/100" */
export function inWords(a: number): string {
  let p = Math.floor(a); const c = Math.round((a - p) * 100);
  let w: string;
  if (p === 0) w = "ZERO";
  else { const parts: string[] = []; for (const [v, l] of [[1e9, "BILLION"], [1e6, "MILLION"], [1e3, "THOUSAND"], [1, ""]] as const) if (p >= v) { parts.push(`${under1000(Math.floor(p / v))} ${l}`.trim()); p %= v; } w = parts.join(" "); }
  w += " PESOS";
  if (c) w += ` AND ${String(c).padStart(2, "0")}/100`;
  return w;
}
export const inFigures = (a: number) => "PHP " + a.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function parsePrice(s: string): number | null { const n = parseFloat(String(s).replace(/[^0-9.]/g, "")); return isFinite(n) && n > 0 ? n : null; }

/** Times Bold covers Latin-1 only: curly quotes and dashes become plain ones, anything else outside it is dropped. */
export const clean = (s: string) => (s || "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/[^\x20-\x7E\xA0-\xFF]/g, "").trim();

/** The text of each blank, in capitals as it prints. */
export function deedValues(d: DeedInput): Record<string, string> {
  const up = (s: string | undefined) => clean(s ?? "").toUpperCase();
  const a = parsePrice(d.price);
  const v: Record<string, string> = {
    place: up(d.place), vendor_name: up(d.vendor_name), vendor_address: up(d.vendor_address), vendee_name: up(d.vendee_name), vendee_address: up(d.vendee_address),
    price: a ? `${inWords(a).replace(/ PESOS/, "")} (${inFigures(a)})` : "",
    make_type: up(d.make_type), motor_no: up(d.motor_no), serial_no: up(d.serial_no), color: up(d.color), plate_no: up(d.plate_no),
    ack_cei_1: up(d.vendor_cei), ack_cei_2: up(d.vendee_cei),
  };
  v.ack_name_1 = v.vendor_name; v.ack_name_2 = v.vendee_name;
  v.ack_name_1b = up(d.vendor2_name); v.ack_cei_1b = up(d.vendor2_cei);
  v.vendor2_name = v.ack_name_1b && `${v.ack_name_1b} AND`; // read down: the co-owner AND the owner
  const rep = up(d.vendor_rep);
  if (rep && v.vendor2_name) v.vendor_name = v.ack_name_1 = `${v.vendor_name}, REP. BY ${rep}`; // no room above: a co-owner is there
  else if (rep) { v.vendor2_name = v.ack_name_1b = `${v.vendor_name},`; v.vendor_name = v.ack_name_1 = `REP. BY ${rep}`; } // read down: the company, then who signs for it
  return v;
}

export type Width = (text: string, size: number) => number;
/** Before the font is loaded: a close enough estimate for Times Bold. */
export const roughWidth: Width = (t, s) => t.length * s * 0.52;
export interface Fit { x: number; y: number; size: number; over: boolean; shrunk: boolean; extended?: boolean }

function layout(key: string, text: string, width: Width): Fit {
  const [x0, x1, y, max, ext] = FIELDS[key]; const w = x1 - x0 - 4; let s = max;
  const floor = ext ? EXT_MIN : MIN_SIZE;
  while (s > floor && width(text, s) > w) s -= 0.25;
  if (width(text, s) <= w) return { x: x0 + 2 + (w - width(text, s)) / 2, y, size: s, over: false, shrunk: s < max };
  if (ext) { // the notary rows may run past the blank, left-aligned, shrinking only as needed
    const we = ext - x0 - 2; s = max;
    while (s > MIN_SIZE && width(text, s) > we) s -= 0.25;
    return { x: x0 + 2, y, size: s, over: width(text, s) > we, shrunk: true, extended: true };
  }
  return { x: x0 + 2 + (w - width(text, s)) / 2, y, size: s, over: true, shrunk: true };
}

/** The price over its two blanks at the largest size that fits. */
function priceLayout(text: string, width: Width): { size: number; over: boolean; shrunk: boolean; parts: { t: string; x: number; y: number }[] } {
  const words = text.split(" ");
  for (let s = PRICE_MAX; s >= MIN_SIZE; s -= 0.25) {
    const lines = ["", ""]; let li = 0, ok = true;
    for (const w of words) {
      const [x0, x1] = PRICE_LINES[li], avail = x1 - x0 - 6, trial = lines[li] ? `${lines[li]} ${w}` : w;
      if (width(trial, s) <= avail) { lines[li] = trial; continue; }
      if (li === 0) { li = 1; if (width(w, s) <= PRICE_LINES[1][1] - PRICE_LINES[1][0] - 6) { lines[1] = w; continue; } }
      ok = false; break;
    }
    if (ok) return { size: s, over: false, shrunk: s < PRICE_MAX, parts: lines.map((t, i) => ({ t, x: PRICE_LINES[i][0] + (PRICE_LINES[i][1] - PRICE_LINES[i][0] - width(t, s)) / 2, y: PRICE_LINES[i][2] })).filter((p) => p.t) };
  }
  return { size: MIN_SIZE, over: true, shrunk: true, parts: [{ t: text, x: PRICE_LINES[0][0] + 3, y: PRICE_LINES[0][2] }] };
}

export interface DeedLayout { texts: { t: string; x: number; y: number; size: number }[]; fits: Record<string, Fit | { over: boolean; shrunk: boolean; size: number; extended?: boolean }>; missing: (keyof DeedInput)[]; tooLong: string[] }

/** Every piece of text to print (y from the top), how each blank fits, and what is still blank. */
/** `open`: blanks this deed leaves empty on purpose (the seller's open deed: the buyer, the price, the place), not counted as missing. */
export function deedLayout(d: DeedInput, width: Width = roughWidth, open: (keyof DeedInput)[] = []): DeedLayout {
  const v = deedValues(d);
  const texts: DeedLayout["texts"] = [], fits: DeedLayout["fits"] = {};
  for (const key of Object.keys(FIELDS)) { const t = v[key]; if (!t) continue; const L = layout(key, t, width); fits[key] = L; texts.push({ t, x: L.x, y: L.y, size: L.size }); }
  if (v.price) { const P = priceLayout(v.price, width); fits.price = P; for (const p of P.parts) texts.push({ t: p.t, x: p.x, y: p.y, size: P.size }); }
  const missing = (Object.keys(DEED_LABELS) as (keyof DeedInput)[]).filter((k) => !open.includes(k)).filter((k) => d[k] !== undefined && !clean(d[k]) || (k === "price" && !parsePrice(d.price)));
  return { texts, fits, missing, tooLong: Object.keys(fits).filter((k) => fits[k].over) };
}
