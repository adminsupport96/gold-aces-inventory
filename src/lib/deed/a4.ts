// The deed of absolute sale set in full on a plain A4 sheet (17 Dec 2026): the pre-printed form's wording with the details in the text, so no form is needed.
// The words follow the form (public/deed/doas-form.jpg); the date stays blank for the notary, as on the form.
import { deedValues, type DeedInput } from "./layout";

export const A4 = { width: 595.28, height: 841.89 };
export type A4Width = (text: string, size: number, bold?: boolean) => number;
export interface A4Line { t: string; x: number; y: number; size: number; bold?: boolean }

const M = { left: 72, right: 72, top: 64, bottom: 48 };
const BLANK = "______________________";
type Run = { t: string; b?: boolean };

/** Lays the deed out at the largest size from 11.5 pt down to 8 pt that fits one page. `open` keys print as blank lines (the seller's open deed). */
export function deedA4(d: DeedInput, width: A4Width, open: (keyof DeedInput)[] = []): { lines: A4Line[]; size: number; overflow: boolean } {
  const v = deedValues(d);
  const val = (k: keyof DeedInput, key = k as string): Run => ({ t: open.includes(k) || !v[key] ? BLANK : v[key], b: !open.includes(k) && !!v[key] });
  let last = { lines: [] as A4Line[], size: 8, overflow: true };
  for (let size = 11.5; size >= 8; size -= 0.5) {
    const r = lay(size);
    last = { lines: r.lines, size, overflow: r.bottom > A4.height - M.bottom };
    if (!last.overflow) break;
  }
  return last;

  function lay(size: number) {
    const lines: A4Line[] = [];
    const lead = size * 1.4, right = A4.width - M.right, full = right - M.left;
    let y = M.top;
    const gap = (n = 1) => { y += lead * n; };
    const center = (t: string, s = size + 1) => { lines.push({ t, x: (A4.width - width(t, s, true)) / 2, y, size: s, bold: true }); gap(); };
    /** Words wrapped from the left margin (`indent` on the first line), plain and bold kept apart. */
    const para = (runs: Run[], indent = 0, x0 = M.left, maxRight = right) => {
      const words = runs.flatMap((r) => r.t.split(/\s+/).filter(Boolean).map((w) => ({ t: w, b: !!r.b })));
      let x = x0 + indent, first = true, cur: A4Line | null = null; // cur: the piece of this line that a word of the same weight joins
      for (const w of words) {
        const space = first || /^[,.;:)]/.test(w.t) ? 0 : width(" ", size, w.b); // a comma after a detail sits against it
        const ww = width(w.t, size, w.b);
        if (!first && x + space + ww > maxRight) { gap(); x = x0; cur = null; }
        else x += space;
        if (cur && !!cur.bold === w.b) cur.t += (space ? " " : "") + w.t;
        else { cur = { t: w.t, x, y, size, ...(w.b ? { bold: true } : {}) }; lines.push(cur); }
        x += ww; first = false;
      }
      gap();
    };
    const at = (t: string, x: number, bold = false) => lines.push({ t, x, y, size, ...(bold ? { bold: true } : {}) });

    center("DEED OF ABSOLUTE SALE", size + 2.5); gap(0.6);
    para([{ t: "This Deed of Absolute Sale is made and executed this" }, { t: BLANK }, { t: "in" }, val("place"), { t: "by:" }], size * 3); gap(0.5);
    para([val("vendor_name"), { t: ", of legal age, and a resident of" }, val("vendor_address"), { t: ", hereinafter referred to as the" }, { t: "VENDOR", b: true }, { t: ", in favor of" }, val("vendee_name"), { t: ", of legal age, and a resident of" }, val("vendee_address"), { t: ", hereinafter referred to as the" }, { t: "VENDEE.", b: true }]); gap(0.5);
    center("WITNESSETH:"); gap(0.4);
    para([{ t: "That for and in consideration of the sum of PESOS:" }, val("price"), { t: "Philippine Currency, receipt of which is hereby acknowledged by the VENDOR from the VENDEE, the VENDOR hereby sells, cedes, transfers, and conveys, absolutely and irrevocably, to the VENDEE, his/her heirs, successors, and assigns, a motor vehicle of which the VENDOR is the absolute owner, more particularly described as follows:" }], size * 3); gap(0.5);
    const lx = M.left + 60, cx = lx + width("Make / Type", size, true) + 24, vx = cx + 14;
    for (const [label, k] of [["Make / Type", "make_type"], ["Motor No.", "motor_no"], ["Serial No.", "serial_no"], ["Color", "color"], ["Plate No.", "plate_no"]] as const) {
      at(label, lx, true); at(":", cx);
      const r = val(k); para([r], 0, vx); y -= lead; gap();
    }
    gap(0.5);
    para([{ t: "The VENDOR further warrants that the said motor vehicle is free and clear from all liens, encumbrances, or claims, and the VENDOR undertakes to defend the VENDEE against any claims or demands from third parties concerning the same." }], size * 3); gap(0.5);
    para([{ t: "IN WITNESS WHEREOF,", b: true }, { t: "the parties have hereunto signed this document on the date and at the place first above written." }], size * 3); gap(1.6);
    const col = full / 2;
    /** One signer: the line to sign on, the name under it (wrapped inside its own half of the page, each line centred), the role. Returns its height in lines. */
    const sign = (name: Run, label: string, x: number): number => {
      const room = col - 12, mid = (t: string, bold = false) => x + (col - width(t, size, bold)) / 2;
      const rows: string[] = [];
      if (name.b) for (const w of name.t.split(/\s+/).filter(Boolean)) {
        const last = rows[rows.length - 1];
        if (last && width(`${last} ${w}`, size, true) <= room) rows[rows.length - 1] = `${last} ${w}`; else rows.push(w);
      }
      lines.push({ t: BLANK + "____", x: mid(BLANK + "____"), y, size }); // the line to sign on
      rows.forEach((t, i) => lines.push({ t, x: Math.max(x, mid(t, true)), y: y + lead * (i + 1), size, bold: true }));
      lines.push({ t: label, x: mid(label), y: y + lead * (rows.length + 1), size });
      return rows.length + 2;
    };
    const tall = Math.max(sign(val("vendee_name"), "VENDEE", M.left), sign(val("vendor_name"), "VENDOR", M.left + col));
    gap(tall + 1.4);
    center("SIGNED IN THE PRESENCE OF:"); gap(1.4);
    at(BLANK, M.left + (col - width(BLANK, size)) / 2); at(BLANK, M.left + col + (col - width(BLANK, size)) / 2); gap(2);
    at("REPUBLIC OF THE PHILIPPINES)", M.left); gap(); at(")s.s", M.left + width("REPUBLIC OF THE PHILIPPINES", size)); gap(1.2);
    center("ACKNOWLEDGEMENT"); gap(0.4);
    para([{ t: "BEFORE ME, A Notary Public, this" }, { t: BLANK }, { t: "personally appeared:" }]); gap(0.3);
    const nx = M.left, ix = M.left + col;
    at("Name", nx + 40); at("Competent Evidence of Identity", ix); gap(1.2);
    for (const [n, c] of [["vendor_name", "vendor_cei"], ["vendee_name", "vendee_cei"]] as const) {
      const top = y;
      para([val(n)], 0, nx, ix - 12); const end = y; y = top;
      para([val(c, c === "vendor_cei" ? "ack_cei_1" : "ack_cei_2")], 0, ix, right); y = Math.max(y, end);
    }
    gap(0.3);
    para([{ t: "known to me and to me known as the same persons who executed the foregoing instrument and acknowledged to me that the same is their voluntary act and deed." }]); gap(0.5);
    para([{ t: "WITNESS MY HAND AND SEAL this" }, { t: BLANK + "____________," }]); gap(0.5);
    at("Doc. No. _____;   Page No. _____;", M.left); gap();
    at("Book No. _____;   Series of _____;", M.left); gap();
    return { lines, bottom: y - lead + size };
  }
}
