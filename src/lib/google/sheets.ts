import "server-only";
import { googleToken } from "./direct";

// One call to the Google Sheets API as the owner's Google account. Only the price list (src/lib/pricelist/sheet.ts) writes, and only
// to its new units tab; the sold units sheet (src/lib/sold/sheet.ts) only reads.

export interface SheetsReply { values?: string[][]; valueRanges?: { range: string; values?: string[][] }[]; updates?: { updatedRange?: string }; sheets?: { properties: { sheetId: number; title: string } }[] }

export async function sheetsCall(spreadsheetId: string, path: string, init?: RequestInit): Promise<SheetsReply> {
  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}${path}`, { ...init, cache: "no-store", signal: AbortSignal.timeout(20_000), headers: { Authorization: `Bearer ${await googleToken()}`, "Content-Type": "application/json" } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`The Google sheet answered: ${body?.error?.message ?? `error ${res.status}`}`);
  return body;
}

/** 'MY TAB'!A1:O, ready for a URL. */
export const cells = (tab: string, a1: string) => encodeURIComponent(`'${tab.replace(/'/g, "''")}'!${a1}`);
