import "server-only";
import { googleToken } from "./direct";

// One call to the Google Sheets API as the owner's Google account. Only the price list (src/lib/pricelist/sheet.ts) writes, and only
// to its new units tab; the sold units sheet (src/lib/sold/sheet.ts) only reads.

export interface SheetsReply { values?: string[][]; valueRanges?: { range: string; values?: string[][] }[]; updates?: { updatedRange?: string }; sheets?: { properties: { sheetId: number; title: string; gridProperties?: { rowCount?: number; columnCount?: number } } }[] }

export async function sheetsCall(spreadsheetId: string, path: string, init?: RequestInit): Promise<SheetsReply> {
  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}${path}`, { ...init, cache: "no-store", signal: AbortSignal.timeout(20_000), headers: { Authorization: `Bearer ${await googleToken()}`, "Content-Type": "application/json" } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`The Google sheet answered: ${body?.error?.message ?? `error ${res.status}`}`);
  return body;
}

/** 'MY TAB'!A1:O, ready for a URL. */
export const cells = (tab: string, a1: string) => encodeURIComponent(`'${tab.replace(/'/g, "''")}'!${a1}`);

/** One read shared by every screen for `ms` (many people, or other programs editing the sheet, cost Google one read); a failed read is not kept. */
export function sharedFor<T>(ms: number, load: () => Promise<T>): (() => Promise<T>) & { clear: () => void } {
  let hit: { at: number; read: Promise<T> } | null = null;
  const get = () => {
    if (!hit || Date.now() - hit.at > ms) {
      const read = load();
      const mine = { at: Date.now(), read };
      read.catch(() => { if (hit === mine) hit = null; });
      hit = mine;
    }
    return hit.read;
  };
  return Object.assign(get, { clear: () => { hit = null; } });
}

const modified = new Map<string, { at: number; v: string }>();
/** When a sheet was last edited (any tab, by anyone), from Drive. Kept 10 seconds, so many open screens ask Google once. */
export async function sheetModified(id: string): Promise<string> {
  const hit = modified.get(id);
  if (hit && Date.now() - hit.at < 10_000) return hit.v;
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?fields=modifiedTime&supportsAllDrives=true`, { cache: "no-store", signal: AbortSignal.timeout(10_000), headers: { Authorization: `Bearer ${await googleToken()}` } });
  if (!res.ok) throw new Error(`Drive answered ${res.status}`);
  const v = String(((await res.json()) as { modifiedTime?: string }).modifiedTime ?? "");
  modified.set(id, { at: Date.now(), v });
  return v;
}
