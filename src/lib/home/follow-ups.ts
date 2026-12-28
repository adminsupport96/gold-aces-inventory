// The clients to follow up, from the marketing team's sheet (29 Dec 2026): pure code, the reading is in follow-ups-server.ts.
// One tab a month ("DECEMBER GA PASULOD & DEALS"), one row a client: REMARKS (VISITED, WAITING FOR STOCKS, RESERVED, SOLD, PASS...), BUYER, UNIT, SALES,
// then the updates from "Update" on, as many columns as they need. The next follow-up is a RED cell after the last note, "12/30 UPDATE"; once the client
// is called the cell gets the note and loses its red: the agents do that from their dashboard (remarkCells).
import { addDays } from "@/lib/dates";

export interface SheetCell { text: string; red: boolean }
export interface FollowUp { key: string; client: string; agent: string; unit: string; /** as typed */ phone: string; /** the last thing written about them, not the reminder itself */ note: string; /** YYYY-MM-DD; null: no next date is set */ due: string | null }
export interface FollowUps { missed: FollowUp[]; today: FollowUp[] }

const MONTHS = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];
/** The month (1 to 12) of a "<MONTH> GA PASULOD & DEALS" tab, and its year when the name has one; null for any other tab. The team makes a new tab each month. */
export function followUpTab(title: string): { month: number; year: number | null } | null {
  const m = /^([A-Z]{3,})\b.*\bPASULOD\b/i.exec(title.trim()), month = m ? MONTHS.findIndex((x) => x.startsWith(m[1].toUpperCase())) + 1 : 0;
  return month ? { month, year: Number(/\b20\d\d\b/.exec(title)?.[0]) || null } : null;
}
/** This month's tab and last month's: a client of December may be due in January. Each with its year. */
export function tabsToRead(titles: string[], today: string): { title: string; year: number; month: number }[] {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
  return [{ year: y, month: m }, m === 1 ? { year: y - 1, month: 12 } : { year: y, month: m - 1 }].flatMap((want) => titles.filter((t) => { const tab = followUpTab(t); return tab?.month === want.month && (tab.year ?? want.year) === want.year; }).slice(0, 1).map((title) => ({ title, ...want })));
}

/** The sheet's light red (#F4CCCC) and any stronger red; not the yellow of a sold row or a pink. */
export const isRed = (c: { red?: number; green?: number; blue?: number } | undefined): boolean => {
  const { red: r = 0, green: g = 0, blue: b = 0 } = c ?? {};
  return r - Math.max(g, b) > 0.06 && Math.abs(g - b) < 0.05;
};

/** The month/day in a red cell ("12/30. UPDATE", "JANUARY UPDATE. 1/2 UPDATE"), in the year nearest the tab's month. */
function dueOf(text: string, tab: { year: number; month: number }): string | null {
  const m = /\b(\d{1,2})\/(\d{1,2})\b/.exec(text);
  if (!m) return null;
  const mo = +m[1], d = +m[2], y = tab.year + (tab.month - mo > 6 ? 1 : mo - tab.month > 6 ? -1 : 0), dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? dt.toISOString().slice(0, 10) : null;
}

/** A remark the app wrote, "12/29. JHAY: no answer": never a reminder, whatever its words. */
const APP_NOTE = /^\d{1,2}\/\d{1,2}\. [A-Z]+: /;
/** Only a reminder, not a note yet: a date and UPDATE or CALL in a few words ("1/4 FOR UPDATE"). It counts even when nobody made it red. */
const isReminder = (text: string) => !APP_NOTE.test(text) && /\b(UPDATE|CALL)\b/i.test(text) && /\d\/\d/.test(text) && text.split(/\s+/).length <= 5;

/** The first Philippine mobile number in the cell, as 09XXXXXXXXX; null when there is none. The sheet drops the leading 0. */
export function mobile(text: string): string | null {
  const m = /(?<!\d)(?:\+?63|0)?(9\d{9})(?!\d)/.exec(text.replace(/[\s().-]/g, ""));
  return m && `0${m[1]}`;
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
interface Update extends SheetCell { /** its column, from 0 */ at: number }
/** The row's update cells that hold something. */
const updatesOf = (r: SheetCell[], first: number): Update[] => r.map((c, at) => ({ at, red: c.red, text: clean(c.text) })).slice(first).filter((c) => c.text);
/** The date the last update asks for a follow-up on; null when it asks for none. */
const dueIn = (last: Update | undefined, tab: { year: number; month: number }) => (last && (isReminder(last.text) || (last.red && !APP_NOTE.test(last.text) && /\bUPDATE\b/i.test(last.text))) ? dueOf(last.text, tab) : null);

const name = (s: string) => s.toLowerCase().replace(/(^|[\s,/&-])\p{L}/gu, (x) => x.toUpperCase());

function columns(rows: SheetCell[][]) {
  const head = (rows[0] ?? []).map((c) => c.text.trim().toUpperCase());
  const [remarks, buyer, unit, sales, first, number] = ["REMARKS", "BUYER", "UNIT", "SALES", "UPDATE", "NUMBER"].map((h) => head.indexOf(h));
  if ([remarks, buyer, unit, sales, first].some((i) => i < 0)) throw new Error("the follow-up tab's headings changed: REMARKS, BUYER, UNIT, SALES and Update are expected in row 1");
  return { remarks, buyer, unit, sales, first, number };
}

/** Every client (lead) of a tab, whatever became of them: the SALES cell of each, "JHAY, MAFFIE" when two share one. */
export function leads(rows: SheetCell[][]): string[] {
  const { remarks, buyer, sales } = columns(rows);
  return rows.slice(1).filter((r) => r[buyer]?.text.trim() || r[remarks]?.text.trim()).map((r) => r[sales]?.text ?? "");
}

/** One tab's clients still being followed up: a red cell asking for an update, or a visit nobody set a next date for. Sold, passed, reserved and waiting-for-stock clients without one are left out. */
export function followUps(rows: SheetCell[][], tab: { year: number; month: number }): FollowUp[] {
  const { remarks, buyer, unit, sales, first, number } = columns(rows);
  return rows.slice(1).flatMap((r, i) => {
    const text = (n: number) => clean(r[n]?.text ?? ""), state = text(remarks).toUpperCase();
    if (!state || /^(SOLD|PASS)/.test(state)) return [];
    const notes = updatesOf(r, first), last = notes.at(-1), reminder = !!last && isReminder(last.text), due = dueIn(last, tab);
    if (!due && !/^(VISITED|PRIORITY)/.test(state)) return [];
    return [{ key: `${tab.month}-${i + 2}`, client: text(buyer) || "No name", agent: name(text(sales)), unit: text(unit), phone: text(number), note: (reminder ? notes.at(-2) : last)?.text ?? "", due }];
  });
}

/** Missed: the date has passed, or none is set. Due today: today's date. Later ones are left out. The oldest first, those with no date last. */
export function sortFollowUps(list: FollowUp[], today: string): FollowUps {
  const missed = list.filter((f) => !f.due || f.due < today).sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9"));
  return { missed, today: list.filter((f) => f.due === today) };
}

/** The latest next call the app takes: the sheet's dates have no year, so one too far ahead would read as past. */
export const lastCallDate = (today: string) => addDays(today, 120);

export interface CellWrite { /** the column, from 0 */ col: number; text?: string; /** "row": back to the row's own color */ fill?: "red" | "row" }
/** Nothing but a date and the words of a reminder ("JANUARY UPDATE. 1/2 UPDATE"): the only cell a remark may replace. */
const ONLY_REMINDER = new RegExp(`^(?:(?:${MONTHS.join("|")}|FOR|TO|UPDATE|CALL|\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?)[\\s.,:-]*)+$`, "i");

/** A remark after a call, the way the team writes it: in the reminder's cell (or the next free one), which loses its red; then the next call in red after it. */
export function remarkCells(head: SheetCell[], row: SheetCell[], tab: { year: number; month: number }, remark: { agent: string; text: string; next: string | null }, today: string): CellWrite[] {
  const { first } = columns([head]), last = updatesOf(row, first).at(-1), asked = !!dueIn(last, tab), over = asked && ONLY_REMINDER.test(last!.text);
  const short = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`, at = !last ? first : over ? last.at : last.at + 1;
  return [
    ...(asked && !over ? [{ col: last!.at, fill: "row" as const }] : []),
    { col: at, text: `${short(today)}. ${remark.agent.toUpperCase()}: ${clean(remark.text)}`, ...(over && { fill: "row" as const }) },
    ...(remark.next ? [{ col: at + 1, text: `${short(remark.next)} UPDATE`, fill: "red" as const }] : []),
  ];
}
