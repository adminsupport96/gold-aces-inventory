// The owner rearranges the app's Google Sheets by hand (29 Dec 2026): the app finds each of its columns by its heading and never writes a heading back. Pure.
const norm = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim().toUpperCase();

/**
 * Where each of the app's headings stands on the tab (0-based); -1: not there, nothing is written for it. A heading the app does not know is the owner's own
 * column. One the app has more than once (REMARKS: the app's, then the officer's) only counts right after the column before it, so an officer's column is
 * never taken for the app's.
 */
export function locate(ours: string[], header: unknown[]): number[] {
  const now = Array.from(header, norm), names = ours.map(norm), out: number[] = [];
  for (const [i, name] of names.entries()) {
    const twice = names.filter((x) => x === name).length > 1, before = i ? out[i - 1] : -1;
    out.push(twice ? (before >= 0 && now[before + 1] === name ? before + 1 : -1) : now.indexOf(name));
  }
  return out;
}
