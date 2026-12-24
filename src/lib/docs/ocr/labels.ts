import type { OcrLine } from "./client";

// Finding a value by its label on a printed form (the rule tried on 2026-12-02): the rest of the label's own line, else the nearest line on the
// same row to its right, else the nearest line just below it. A line that is itself a label is never a value, and a line belongs to the label
// nearest above or left of it: on a tilted CR the chassis value sat "on the row" of ENGINE NO (2026-12-03), but CHASSIS NO is nearer to it.

const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hasWord = (text: string, w: string) => new RegExp(`(^|[^A-Z0-9])${escape(w)}($|[^A-Z0-9])`).test(text.toUpperCase());
/** A line read with less confidence than this is a smudge, a seal or a signature, never a value (a seal on the 2026-12-02 CR read "TV" at 0.48). */
const NOISE = 0.6;

export const isLabel = (text: string, labelWords: string[]) => labelWords.some((w) => hasWord(text, w));

/** How many letters differ (added, missing or changed). */
export function lettersOff(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** The lines with a misread label put right ("ENGWENO." is ENGINE NO, "OSERIES" is SERIES: a stamp over a photocopied CR, 24 Dec 2026). One letter in
 *  three may be wrong; a label of 5 letters or fewer must be exact, and so must one beside digits. */
export function mendLabels(lines: OcrLine[], labelWords: string[]): OcrLine[] {
  const letters = (v: string) => v.toUpperCase().replace(/[^A-Z]/g, "");
  const long = labelWords.map((word) => ({ word, bare: letters(word) })).filter((l) => l.bare.length > 5);
  return lines.map((line) => {
    if (/\d/.test(line.text) || isLabel(line.text, labelWords)) return line;
    const bare = letters(line.text);
    const near = long.map((l) => ({ ...l, off: lettersOff(bare, l.bare) })).filter((l) => l.off <= Math.floor(l.bare.length / 3)).sort((a, b) => a.off - b.off)[0];
    return near ? { ...line, text: near.word } : line;
  });
}

/** The label a value line belongs to: the nearest label that starts above or left of it (a line's height of slack: the CR owner's name starts left
 * of its label), measured from the label's end, where its value starts. A row counts three times a column, and a label starting below the value
 * six times: "Plate No:" on the value's own row wins over the "PAYMENT DETAILS" heading above it and the right-aligned "File No:" just below it,
 * and "RECEIVED FROM" wins over the "ADDRESS" label just under the owner's name (the LTMS OR). */
function ownerOf(b: OcrLine, labelLines: OcrLine[]): OcrLine | null {
  const tol = b.y1 - b.y0;
  let best: OcrLine | null = null, bestD = Infinity;
  for (const l of labelLines) {
    if (l.x0 > b.x0 + tol || l.y0 > b.y0 + tol) continue;
    const dy = (b.y0 + b.y1) / 2 - (l.y0 + l.y1) / 2; // by their middles: the OR's colour is printed a little higher than "Color:" and closer to the top of "Fuel Type:" (19 Dec 2026)
    const d = Math.max(0, b.x0 - l.x1) ** 2 + ((dy < 0 ? 6 : 3) * dy) ** 2;
    if (d < bestD) { best = l; bestD = d; }
  }
  return best;
}

/** The rest of a label's line, up to the next label on it ("CR 274434580. DATE: 06/20/2017" → "274434580."). */
function restOf(text: string, from: number, labelWords: string[]): string {
  let rest = text.slice(from);
  const up = rest.toUpperCase();
  for (const w of labelWords) {
    const m = new RegExp(`(^|[^A-Z0-9])${escape(w)}($|[^A-Z0-9])`).exec(up);
    if (m && m.index + m[1].length > 0) rest = rest.slice(0, Math.min(rest.length, m.index + m[1].length));
  }
  return rest.replace(/^[\s:.\-/]+/, "").trim(); // "MAKE/BRAND": what follows MAKE starts with the slash
}

/** `under`: the form prints every value under its label (the CRs), so a line higher than the label is something else (a stamp). */
export function valueNear(lines: OcrLine[], labels: string[], fits: (v: string) => boolean, labelWords: string[], under = false): { value: string; score: number } | null {
  const labelLines = lines.filter((l) => isLabel(l.text, labelWords));
  for (const lab of lines) {
    const up = lab.text.toUpperCase();
    const hit = labels.find((l) => hasWord(up, l));
    if (!hit) continue;
    const rest = restOf(lab.text, up.indexOf(hit) + hit.length, labelWords);
    if (rest && !isLabel(rest, labelWords) && fits(rest)) return { value: rest, score: lab.score };
    const h = lab.y1 - lab.y0, cy = (lab.y0 + lab.y1) / 2;
    const owners = labelLines.includes(lab) ? labelLines : [...labelLines, lab];
    const others = lines.filter((b) => b !== lab && b.score >= NOISE && !isLabel(b.text, labelWords) && ownerOf(b, owners) === lab);
    const dist = (b: OcrLine) => (b.x0 - lab.x0) ** 2 + (b.y0 - lab.y0) ** 2;
    const right = others.filter((b) => Math.abs((b.y0 + b.y1) / 2 - cy) < h && b.x0 > lab.x0 && (!under || (b.y0 + b.y1) / 2 > cy - h * 0.25)).sort((a, b) => dist(a) - dist(b));
    const below = others.filter((b) => {
      const by = (b.y0 + b.y1) / 2; // by its middle: the boxes are drawn wider than the text and overlap the label
      return by > lab.y1 - h * 0.5 && by < lab.y1 + h * 3 && b.x1 > lab.x0 - h * 2 && b.x0 < lab.x1 + h * 12;
    }).sort((a, b) => dist(a) - dist(b));
    for (const b of [...right, ...below]) if (fits(b.text.trim())) return { value: b.text.trim(), score: b.score };
  }
  return null;
}
