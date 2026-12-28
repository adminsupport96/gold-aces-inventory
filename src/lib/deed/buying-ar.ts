// The acknowledgment receipt the seller signs when Gold Aces pays them for the car (the owner's paper, 19 Dec 2026): the whole form on short bond,
// filled from the Seller card, the buying price and the checked CR. Pure: the browser draws the same ops on screen and into the PDF.
import { clean, inWords, parsePrice } from "./layout";

export const AR_PAGE = { width: 612, height: 792 }; // short bond (8.5 x 11 in)
export type ArFont = "serif" | "serifBold" | "sansBold" | "fill";
export type ArWidth = (text: string, size: number, font: ArFont) => number;
export type ArOp = { t: string; x: number; y: number; size: number; font: ArFont } | { x1: number; y1: number; x2: number; y2: number };

export interface ArInput {
  received_by: string; amount: string; method: string; from: string; paying_for: string;
  make_type: string; motor_no: string; serial_no: string; color: string; plate_no: string;
  date: string; place: string; breakdown: string; total: string;
}

export const pesos = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** "SIX HUNDRED FORTY THOUSAND PESOS ONLY (640,000.00) in Cheque" */
export function amountLine(amount: string, method: string): string {
  const a = parsePrice(amount);
  return a ? `${inWords(a)} ONLY (${pesos(a)})${clean(method) ? ` in ${clean(method)}` : ""}` : "";
}
export const ordinal = (d: number) => d + (d % 100 >= 11 && d % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][d % 10] ?? "th");
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** The breakdown's first lines: the agreed (buying) price, then whatever was paid or is left. */
export const breakdownStart = (buyingPrice: number | null) => (buyingPrice ? `Agreed price ${pesos(buyingPrice)}` : "");

export const roughArWidth: ArWidth = (t, s, f) => t.length * s * (f === "sansBold" ? 0.58 : 0.5);

const LEFT = 90, RIGHT = 522, SIZE = 12, LEAD = 21;

/** Words that wrap across lines; a blank (`fill`) is underlined, at least `min` wide when it fits one line, its value printed in the middle of the line. */
function paragraph(parts: (string | { v: string; min: number })[], y: number, indent: number, w: ArWidth, ops: ArOp[]): number {
  type Item = { t: string; w: number; gid: number | null; font: ArFont };
  const items: Item[] = [];
  parts.forEach((p, gid) => {
    if (typeof p === "string") { for (const t of p.split(" ")) items.push({ t, w: w(t, SIZE, "serif"), gid: null, font: "serif" }); return; }
    const words = clean(p.v).split(/\s+/).filter(Boolean);
    if (!words.length) { items.push({ t: "", w: p.min, gid, font: "fill" }); return; }
    const group = words.map((t) => ({ t, w: w(t, SIZE - 1, "fill"), gid, font: "fill" as const }));
    const used = group.reduce((s, g) => s + g.w, 0) + (group.length - 1) * w(" ", SIZE, "serif");
    // the room left on the line goes half before the value (an empty piece of the same blank) and half after it: the value sits centered
    const half = Math.max(0, p.min - used) / 2, sp = w(" ", SIZE, "serif");
    if (half > sp) items.push({ t: "", w: half - sp, gid, font: "fill" }); else group[group.length - 1].w += half;
    group[group.length - 1].w += half;
    items.push(...group);
  });
  const sp = w(" ", SIZE, "serif");
  const placed: (Item & { x: number; y: number })[] = [];
  let x = LEFT + indent;
  for (const it of items) {
    if (x + it.w > RIGHT && x > LEFT + indent * Number(!placed.length)) { y += LEAD; x = LEFT; }
    placed.push({ ...it, x, y });
    x += it.w + sp;
  }
  for (const p of placed) if (p.t) ops.push({ t: p.t, x: p.x, y: p.y, size: p.font === "fill" ? SIZE - 1 : SIZE, font: p.font });
  for (let i = 0; i < placed.length; i++) {
    const a = placed[i]; if (a.gid === null || (i > 0 && placed[i - 1].gid === a.gid && placed[i - 1].y === a.y)) continue;
    let j = i; while (j + 1 < placed.length && placed[j + 1].gid === a.gid && placed[j + 1].y === a.y) j++;
    ops.push({ x1: a.x - 2, y1: a.y + 2.5, x2: placed[j].x + placed[j].w + 2, y2: a.y + 2.5 });
  }
  return y;
}

/** The value on a fixed line, smaller when it is too long (never below 7 pt); `center`: in the middle of the `max` wide line. */
export function fit(t: string, x: number, y: number, max: number, size: number, w: ArWidth, ops: ArOp[], center = false) {
  const v = clean(t); if (!v) return;
  let s = size; while (s > 7 && w(v, s, "fill") > max) s -= 0.5;
  ops.push({ t: v, x: center ? x + Math.max(0, max - w(v, s, "fill")) / 2 : x, y, size: s, font: "fill" });
}

/** The form's ops, and `dropped`: breakdown lines that did not fit in the box (not printed). `two`: both owners sign, each on their own line. */
export function arLayout(d: ArInput, w: ArWidth = roughArWidth, two = false): { ops: ArOp[]; dropped: number } {
  const ops: ArOp[] = [];
  const title = "ACKNOWLEDGMENT RECEIPT";
  ops.push({ t: title, x: (AR_PAGE.width - w(title, 12, "serifBold")) / 2, y: 100, size: 12, font: "serifBold" });

  let y = paragraph([`This is to acknowledge that ${two ? "we" : "I"},`, { v: d.received_by, min: 190 }, "received a total amount of", { v: amountLine(d.amount, d.method), min: 330 },
    "payment from", { v: d.from, min: 190 }, "as proof for paying the", { v: d.paying_for, min: 120 }, "for the unit with the following details:"], 145, 36, w, ops);

  y += two ? 34 : 45; // the second signature's room
  const rows: [string, string][] = [["Make / Type", d.make_type], ["Motor No.", d.motor_no], ["Serial No.", d.serial_no], ["Color", d.color], ["Plate No.", d.plate_no]];
  for (const [label, v] of rows) {
    ops.push({ t: label, x: 180, y, size: 11, font: "sansBold" }, { t: ":", x: 318, y, size: 11, font: "sansBold" }, { x1: 324, y1: y + 2.5, x2: 500, y2: y + 2.5 });
    fit(v, 328, y, 168, 11, w, ops, true);
    y += 27;
  }

  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d.date.trim());
  y = paragraph(["Received this", { v: m ? ordinal(+m[3]) : "", min: 40 }, "day of", { v: m ? MONTHS[+m[2] - 1] : "", min: 110 }, ",", { v: m ? m[1] : "", min: 36 }, `in ${clean(d.place) || "____________"}`], y + 20, 0, w, ops);

  y += two ? 38 : 52;
  ops.push({ t: "RECEIVED BY:", x: LEFT, y, size: 11, font: "serif" }, { t: "RELEASED BY:", x: 340, y, size: 11, font: "serif" });
  y += two ? 38 : 48;
  if (two) { ops.push({ x1: LEFT, y1: y, x2: LEFT + 182, y2: y }); y += 34; }
  for (const x of [LEFT, 340]) ops.push({ x1: x, y1: y, x2: x + 182, y2: y }, { t: "Signature over Printed Name/Date", x: x + 14, y: y + 14, size: 11, font: "serif" });

  y += two ? 40 : 58;
  const mid = 310, bottom = two ? 756 : Math.max(y + 130, 740);
  ops.push({ t: "BREAKDOWN:", x: LEFT, y, size: 11, font: "sansBold" }, { x1: LEFT, y1: y + 6, x2: RIGHT, y2: y + 6 }, { x1: mid, y1: y - 6, x2: mid, y2: bottom + 6 },
    { x1: LEFT, y1: bottom - 14, x2: RIGHT, y2: bottom - 14 }, { t: "TOTAL", x: LEFT, y: bottom, size: 11, font: "sansBold" });
  const lines = d.breakdown.split("\n").map((l) => l.trim()).filter(Boolean);
  const room = Math.floor((bottom - 14 - (y + 6) - 8) / 14);
  lines.slice(0, room).forEach((l, i) => fit(l, mid + 6, y + 22 + i * 14, RIGHT - mid - 8, 10, w, ops));
  fit(d.total, mid + 6, bottom, RIGHT - mid - 8, 11, w, ops);
  return { ops, dropped: Math.max(0, lines.length - room) };
}

export const arFileName = (plate: string, date: string) => `AR_${plate}_${date}.pdf`;
