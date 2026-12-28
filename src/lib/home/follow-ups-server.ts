import "server-only";
import { cells, sharedFor, sheetsCall } from "@/lib/google/sheets";
import { manilaToday } from "@/lib/dates";
import { agentsOf } from "./sales-manager";
import { followUps, isRed, leads, remarkCells, tabsToRead, type FollowUp, type SheetCell } from "./follow-ups";

// The marketing team's sheet (PASULOD_SHEET_ID). The app writes one thing on it: a salesperson's remark and next call, in their own client's row (writeRemark).
export const followUpsOn = () => Boolean(process.env.PASULOD_SHEET_ID?.trim());
const sheetId = () => process.env.PASULOD_SHEET_ID!.trim();

type Color = { red?: number; green?: number; blue?: number };
type RawRow = { values?: { formattedValue?: string; effectiveFormat?: { backgroundColor?: Color } }[] };
type RawSheet = { properties: { title: string; sheetId: number }; data?: { rowData?: RawRow[] }[] };
/** The columns read, A to AZ: the updates end far before it. */
const COLUMNS = 52;
const toCells = (r: RawRow | undefined): SheetCell[] => (r?.values ?? []).map((c) => ({ text: c.formattedValue ?? "", red: isRed(c.effectiveFormat?.backgroundColor) }));
const readRanges = async (ranges: string[]) => ((await sheetsCall(sheetId(), `?fields=sheets(properties(title,sheetId),data(rowData(values(formattedValue,effectiveFormat.backgroundColor))))&${ranges.map((r) => `ranges=${r}`).join("&")}`)) as { sheets?: RawSheet[] }).sheets ?? [];
const openTabs = async (today: string) => tabsToRead(((await sheetsCall(sheetId(), "?fields=sheets.properties.title")).sheets ?? []).map((s) => s.properties.title), today);

/** `list`: every client still being followed up. `leads`: whose each client of this month's tab is; empty before the month has its tab. */
export interface Marketing { list: FollowUp[]; leads: string[] }

/** Every agent's clients, kept 10 seconds for every screen. */
export const loadMarketing = sharedFor(10_000, async (): Promise<Marketing> => {
  const today = manilaToday(), tabs = await openTabs(today);
  if (!tabs.length) throw new Error("no GA PASULOD & DEALS tab for this month or the last");
  const got = await readRanges(tabs.map((t) => cells(t.title, "A1:AZ")));
  const read = tabs.map((t) => ({ t, cells: (got.find((s) => s.properties.title === t.title)?.data?.[0]?.rowData ?? []).map(toCells) }));
  return { list: read.flatMap(({ t, cells: c }) => followUps(c, t)), leads: read.filter(({ t }) => t.month === Number(today.slice(5, 7))).flatMap(({ cells: c }) => leads(c)) };
});

/** Writes an agent's remark in the client's row, read again just before: false, and nothing written, when it is not the row they saw or not their client. */
export async function writeRemark(seen: Pick<FollowUp, "key" | "client" | "phone" | "note" | "due">, remark: { agent: string; text: string; next: string | null }, today: string): Promise<boolean> {
  const [month, row] = seen.key.split("-").map(Number), tab = (await openTabs(today)).find((t) => t.month === month);
  if (!tab || row < 2) return false;
  const sheet = (await readRanges([cells(tab.title, "A1:AZ1"), cells(tab.title, `A${row}:AZ${row}`)]))[0], raw = sheet?.data?.[1]?.rowData?.[0];
  const head = toCells(sheet?.data?.[0]?.rowData?.[0]), now = toCells(raw), f = followUps([head, now], tab)[0];
  if (!f || !agentsOf(f.agent).includes(remark.agent) || (["client", "phone", "note", "due"] as const).some((k) => f[k] !== seen[k])) return false;
  const writes = remarkCells(head, now, tab, remark, today);
  if (writes.some((w) => w.col >= COLUMNS)) throw new Error(`row ${row} of ${tab.title} has no free update cell`);
  const rowColor = (col: number) => raw?.values?.slice(0, col).findLast((c) => !isRed(c.effectiveFormat?.backgroundColor))?.effectiveFormat?.backgroundColor;
  await sheetsCall(sheetId(), ":batchUpdate", { method: "POST", body: JSON.stringify({ requests: writes.map((w) => ({ updateCells: {
    range: { sheetId: sheet.properties.sheetId, startRowIndex: row - 1, endRowIndex: row, startColumnIndex: w.col, endColumnIndex: w.col + 1 },
    rows: [{ values: [{ ...(w.text && { userEnteredValue: { stringValue: w.text } }), ...(w.fill && { userEnteredFormat: { backgroundColor: w.fill === "red" ? { red: 0xf4 / 255, green: 0xcc / 255, blue: 0xcc / 255 } : rowColor(w.col) } }) }] }],
    fields: [w.text && "userEnteredValue", w.fill && "userEnteredFormat.backgroundColor"].filter(Boolean).join(","),
  } })) }) });
  loadMarketing.clear();
  return true;
}
