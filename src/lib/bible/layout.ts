// The 2027 masterfile ("GA Bible", 28 Dec 2026): its tabs, columns, colors and formulas, as Google Sheets requests. Pure. The rows are in rows.ts,
// the calls in sheet.ts. The app owns the "app" columns; the "officer" columns are typed on the sheet and are never written by the app. A "pick" column
// belongs to both (29 Dec 2026): the app fills it, and what the officer picks from its dropdown is saved in the app (picksOf in rows.ts).
import { CLASSIFICATIONS, CR_VALUES, OR_VALUES, PAPER_VALUES } from "@/lib/docsbible/normalize";
import { OR_WINDOW_DAYS } from "@/lib/docsbible/or-expiry";
import { locate } from "@/lib/google/headings";

/** shortcut: one year per sheet; for 2028 change this and clear or replace the 2027 tabs (their ids carry the year). */
export const BIBLE_YEAR = 2027;

/** A cell the app writes: text, a number (dates and money too), or one of the app's own formulas. "" empties it. */
export type Cell = string | number | { formula: string };
type Who = "id" | "app" | "pick" | "officer" | "formula" | "gap";
type Kind = "text" | "number" | "date" | "month" | "money" | "formula";
export interface Column { header: string; who: Who; kind: Kind; width: number; /** its dropdown */ choices?: readonly string[] }
const col = (header: string, who: Who, kind: Kind, width: number): Column => ({ header, who, kind, width });
const app = (header: string, width: number, kind: Kind = "text") => col(header, "app", kind, width);
const officer = (header: string, width: number, kind: Kind = "text") => col(header, "officer", kind, width);
const pick = (header: string, width: number, choices: readonly string[]): Column => ({ ...col(header, "pick", "text", width), choices });
/** VEHICLE STATUS as rows.ts writes it: the app's own words for a car's state, and REMOVED. */
const VEHICLE_STATUSES = ["AVAILABLE", "RESERVED", "SOLD", "SHIPPED", "FOR REPAIR", "NOT FOR SALE", "SELL AS IS", "REMOVED"];

export const DOCS_COLUMNS: Column[] = [
  col("CAR ID", "id", "text", 100), app("Date Arrived", 80, "date"), app("Units", 45, "number"), app("YM", 60), app("MAKE & MODEL", 240), app("COLOR", 210), app("ODO", 65, "number"), app("TRANS", 50),
  app("CONDUCTION", 65), app("PLATE #", 90), app("ENGINE#", 150), app("CHASSIS#", 150), app("FUEL", 100), app("ORIGIN", 135), app("OWNER", 175), app("REMARKS", 235), app("w/ spare key", 65),
  { ...app("VEHICLE STATUS", 150), choices: VEHICLE_STATUSES }, pick("CLASSIFICATION", 175, CLASSIFICATIONS), app("BANK/ SOURCE", 115), app("RENEWAL", 90, "month"), app("COMPLETE DOCS?", 100),
  ...["CR", "OR", "DEED OF SALE", "SELLER'S ID", "SEC CERT", "SEC ID'S", "BOARDS RESO", "ENCUMBERED", "CHATTEL", "PROMISSORY", "STENCIL"].map((h) => pick(h, 110, h === "OR" ? OR_VALUES : h === "CR" ? CR_VALUES : PAPER_VALUES)),
  officer("OTHER DOCS ATTACHED", 290), col("PAPER STATUS", "formula", "formula", 125),
  ...["REMARKS I", "REMARKS II", "REMARKS", "REMARKS", "REMARKS", "REMARKS"].map((h) => officer(h, 320)),
  app("APP WROTE", 100), // hidden: what the app last put in the pick columns, so a pick is told apart from a change in the app
  officer("BODY TYPE", 100), // read only, for the deed: the owner's other app fills it (2 Jan 2027). Last, so INVENTORY's formula keeps its columns
];
export const MONTH_COLUMNS: Column[] = [
  app("#", 40, "number"), app("MARKETING", 95), app("SALES", 95), app("YM", 45), app("MAKE", 100), app("MODEL", 150), app("TR", 40), app("PLATE NUMBER", 95), app("RELEASE DATE w/ NOTES", 150), app("FIRM", 100),
  col("", "gap", "text", 20), app("STATUS", 100), app("AGREED PRICE", 105, "money"), app("RESERVATION", 105, "money"), app("PARTIAL PAYMENT", 105, "money"), app("FULL PAYMENT", 105, "money"), app("BALANCE", 105, "money"),
  app("SOLD TO", 180), app("CONTACT #", 100), app("ADDRESS", 240), officer("DOCS DATE SUBMITTED", 100, "date"), officer("TOW DATE RECEIVED", 100, "date"), officer("TRANSFER STATUS", 130), officer("BATCH / REMARKS", 160),
  ...Array.from({ length: 10 }, () => officer("UPDATES", 220)), col("SALE KEY", "id", "text", 100), app("LINK ID", 100),
];
/** Where things are, by the names above (0-based). */
const at = (cols: Column[], header: string) => cols.findIndex((c) => c.header === header);
export const DOCS = { id: 0, plate: at(DOCS_COLUMNS, "PLATE #"), status: at(DOCS_COLUMNS, "VEHICLE STATUS"), complete: at(DOCS_COLUMNS, "COMPLETE DOCS?"), paper: at(DOCS_COLUMNS, "PAPER STATUS"), renewal: at(DOCS_COLUMNS, "RENEWAL"), wrote: at(DOCS_COLUMNS, "APP WROTE"), firstRow: 2 } as const;
export const MONTH = { id: at(MONTH_COLUMNS, "SALE KEY"), status: at(MONTH_COLUMNS, "STATUS"), buyer: at(MONTH_COLUMNS, "SOLD TO"), transfer: at(MONTH_COLUMNS, "TRANSFER STATUS"), batch: at(MONTH_COLUMNS, "BATCH / REMARKS"), link: at(MONTH_COLUMNS, "LINK ID"), firstRow: 1 } as const;

export const TRANSFER_STATUSES = ["PENDING DOCS", "FOR SUBMISSION", "LTO", "FINANCING", "PENDING SALES", "C/O BUYER", "RESERVED", "TRANSFERRED"] as const;

// ---------------- the tabs ----------------

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEPT", "OCT", "NOV", "DEC"];
export interface Tab { key: string; /** the tab's own id in the spreadsheet, chosen by the app: a renamed tab is still found */ sheetId: number; title: string; kind: "docs" | "month" | "inventory" | "done" | "summary" | "link"; rows: number }
const tab = (n: number, key: string, title: string, kind: Tab["kind"], rows: number): Tab => ({ key, sheetId: BIBLE_YEAR * 1000 + n, title, kind, rows });
/** In the order they stand. A month's key is its month, "2027-01". */
export const TABS: Tab[] = [
  tab(0, "docs", `DOCS ${BIBLE_YEAR}`, "docs", 2000), tab(1, "inventory", "INVENTORY", "inventory", 2000),
  ...MONTHS.map((m, i) => tab(2 + i, `${BIBLE_YEAR}-${String(i + 1).padStart(2, "0")}`, `${m} ${BIBLE_YEAR}`, "month", 400)),
  tab(14, "done", "DONE TRANSFER", "done", 5000), tab(15, "summary", "SUMMARY", "summary", 30), tab(16, "link", "LINK", "link", 5000),
];
/** JAN to DEC of the year before (30 Dec 2026), copied once from the owner's own bible: followed like the others while they are on the sheet, never made. */
export const PAST_MONTHS: Tab[] = MONTHS.map((m, i) => ({ key: `${BIBLE_YEAR - 1}-${String(i + 1).padStart(2, "0")}`, sheetId: (BIBLE_YEAR - 1) * 1000 + 1 + i, title: `${m} ${BIBLE_YEAR - 1}`, kind: "month", rows: 400 }));
export const TAB = Object.fromEntries([...TABS, ...PAST_MONTHS].map((t) => [t.key, t])) as Record<string, Tab>;
export const MONTH_TABS = TABS.filter((t) => t.kind === "month");
const DONE_HEADERS = ["#", "DATE", "SALES", "YM", "MAKE", "MODEL", "PLATE", "BUYER'S NAME", "FIRM"], DONE_FROM = ["#", "TOW DATE RECEIVED", "SALES", "YM", "MAKE", "MODEL", "PLATE NUMBER", "SOLD TO", "FIRM"];

export const letter = (i: number): string => (i >= 26 ? letter(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
/** Each tab's name as it stands now in the spreadsheet (the app's own name when it was not renamed). */
export type Names = Record<string, string>;
const q = (name: string) => `'${name.replace(/'/g, "''")}'!`;

// ---------------- the formulas ----------------

/** PAPER STATUS of one car row (1-based): the transfer status picked on its sale's month tab. Relative, so the tab can be sorted. */
export const paperStatus = (row: number, names: Names) => `=IF($A${row}="","",IFERROR(VLOOKUP($A${row},${q(names.link)}$A:$B,2,FALSE),""))`;
/** One block under the other, a block per month (the past ones that are there too): {'JAN 2027'!AJ2:AJ,'JAN 2027'!W2:W;…}. */
const stacked = (names: Names, cols: number[]) => `{${[...PAST_MONTHS.filter((m) => names[m.key]), ...MONTH_TABS].map((m) => cols.map((c) => `${q(names[m.key])}${letter(c)}2:${letter(c)}`).join(",")).join(";")}}`;
function viewFormula(kind: Tab["kind"], names: Names): string {
  if (kind === "link") return `=IFERROR(FILTER(${stacked(names, [MONTH.link, MONTH.transfer])},${stacked(names, [MONTH.link])}<>""),"")`;
  if (kind === "done") return `=IFERROR(FILTER(${stacked(names, DONE_FROM.map((h) => at(MONTH_COLUMNS, h)))},${stacked(names, [MONTH.transfer])}="TRANSFERRED"),"")`;
  const d = q(names.docs), last = letter(DOCS.wrote - 1), status = letter(DOCS.status);
  return `=IFERROR(FILTER(${d}B3:${last},${d}A3:A<>"",${d}${status}3:${status}<>"SOLD",${d}${status}3:${status}<>"SHIPPED",${d}${status}3:${status}<>"REMOVED"),"")`;
}

// ---------------- the requests ----------------

export type Request = Record<string, unknown>;
const rgb = (hex: string) => ({ red: parseInt(hex.slice(1, 3), 16) / 255, green: parseInt(hex.slice(3, 5), 16) / 255, blue: parseInt(hex.slice(5, 7), 16) / 255 });
const range = (sheetId: number, r0: number, r1: number | undefined, c0: number, c1: number) => ({ sheetId, startRowIndex: r0, ...(r1 === undefined ? {} : { endRowIndex: r1 }), startColumnIndex: c0, endColumnIndex: c1 });
const valueOf = (c: Cell) => (c === "" ? {} : { userEnteredValue: typeof c === "number" ? { numberValue: c } : typeof c === "string" ? { stringValue: c } : { formulaValue: c.formula } });

/** Cells side by side, from one row and column (0-based). Text goes in as text whatever it looks like: a name starting with = never runs, 1E5 stays 1E5. */
export interface Write { tab: string; row: number; col: number; values: Cell[] }
export const writeRequest = (w: Write): Request => ({ updateCells: { range: range(TAB[w.tab].sheetId, w.row, w.row + 1, w.col, w.col + w.values.length), rows: [{ values: w.values.map(valueOf) }], fields: "userEnteredValue" } });

const FORMAT: Partial<Record<Kind, { type: string; pattern?: string }>> = { text: { type: "TEXT" }, date: { type: "DATE", pattern: "mm/dd/yyyy" }, month: { type: "DATE", pattern: "mm/yyyy" }, money: { type: "NUMBER", pattern: '"₱"#,##0.00' }, number: { type: "NUMBER", pattern: "0" } };
const FONT = { docs: "Garamond", inventory: "Garamond", month: "Times New Roman", done: "Times New Roman", summary: "Times New Roman", link: "Times New Roman" };
const APP = "#A64D79", OFFICER = "#1C4587";
const LEFT = /^(MAKE & MODEL|COLOR|ENGINE#|CHASSIS#|OWNER|REMARKS.*)$/;

function columnsOf(kind: Tab["kind"]): Column[] {
  if (kind === "docs") return DOCS_COLUMNS;
  if (kind === "month") return MONTH_COLUMNS;
  if (kind === "inventory") return DOCS_COLUMNS.slice(1, DOCS.wrote).map((c) => ({ ...c, who: "app" }));
  if (kind === "done") return DONE_HEADERS.map((h, i) => { const c = MONTH_COLUMNS[at(MONTH_COLUMNS, DONE_FROM[i])]; return { ...c, header: h, who: "app" }; });
  if (kind === "summary") return [app("TRANSFER STATUS", 150), ...MONTHS.map((m) => app(m, 60, "number"))];
  return [app("CAR ID", 100), app("TRANSFER STATUS", 150)];
}
/** Rows above the data. */
const headRows = (kind: Tab["kind"]) => (kind === "docs" || kind === "inventory" ? 2 : 1);

/** The body's fonts, number formats and dropdowns from one row down (also on rows added when a tab is full). */
export function bodyRequests(t: Tab, from: number): Request[] {
  const wrapped = t.kind === "docs" || t.kind === "inventory"; // as the owner's own bible: wrapped, centered but for the long texts
  const place = (c: Column) => (wrapped ? { horizontalAlignment: LEFT.test(c.header) ? "LEFT" : "CENTER", verticalAlignment: "MIDDLE", wrapStrategy: "WRAP" } : {});
  const out: Request[] = columnsOf(t.kind).map((c, i) => ({ repeatCell: { range: range(t.sheetId, from, undefined, i, i + 1), cell: { userEnteredFormat: { textFormat: { fontFamily: FONT[t.kind], fontSize: 9 }, ...(FORMAT[c.kind] ? { numberFormat: FORMAT[c.kind] } : {}), ...place(c) } }, fields: `userEnteredFormat(textFormat,numberFormat${wrapped ? ",horizontalAlignment,verticalAlignment,wrapStrategy" : ""})` } }));
  const rule = (i: number, condition: unknown) => out.push({ setDataValidation: { range: range(t.sheetId, from, undefined, i, i + 1), rule: { condition, strict: true, showCustomUi: true } } });
  const list = (i: number, values: readonly string[]) => rule(i, { type: "ONE_OF_LIST", values: values.map((userEnteredValue) => ({ userEnteredValue })) });
  if (t.kind === "docs") DOCS_COLUMNS.forEach((c, i) => { if (c.choices) list(i, c.choices); }); // none on INVENTORY: a pick there would break its formula
  if (t.kind !== "month") return out;
  list(MONTH.transfer, TRANSFER_STATUSES);
  for (const h of ["DOCS DATE SUBMITTED", "TOW DATE RECEIVED"]) rule(at(MONTH_COLUMNS, h), { type: "DATE_IS_VALID" });
  return out;
}

type Color = { cols: [number, number]; formula: string; back: string; text?: string };
const addColors = (t: Tab, rules: Color[]): Request[] => rules.map((r, index) => ({ addConditionalFormatRule: { index, rule: { ranges: [range(t.sheetId, headRows(t.kind), undefined, r.cols[0], r.cols[1])], booleanRule: { condition: { type: "CUSTOM_FORMULA", values: [{ userEnteredValue: r.formula }] }, format: { backgroundColor: rgb(r.back), ...(r.text ? { textFormat: { foregroundColor: rgb(r.text) } } : {}) } } } } }));
/** The colors added on 29 Dec 2026: an OR past its renewal is red, one due within 30 days yellow (OR_WINDOW_DAYS, as in the app) (not on a sold car, gray on DOCS); a shipped car's row is red. */
function addedColors(t: Tab): Color[] {
  const shift = t.kind === "docs" ? 0 : 1, row = headRows(t.kind) + 1, on = `$${letter(DOCS.renewal - shift)}${row}`, status = `$${letter(DOCS.status - shift)}${row}`, cols: [number, number] = [DOCS.renewal - shift, DOCS.renewal - shift + 1];
  return [
    { cols, formula: `=AND(ISNUMBER(${on}),${on}<TODAY(),${status}<>"SOLD")`, back: "#FF0000" }, { cols, formula: `=AND(ISNUMBER(${on}),${on}<=TODAY()+${OR_WINDOW_DAYS},${status}<>"SOLD")`, back: "#FFFF00" },
    ...(t.kind === "docs" ? [{ cols: [0, DOCS.wrote] as [number, number], formula: `=${status}="SHIPPED"`, back: "#FF0000" }] : []),
  ];
}
/** The colors by rule: the first that fits a cell wins. */
function colorRequests(t: Tab): Request[] {
  const rules: Color[] = [], row = headRows(t.kind) + 1;
  const is = (i: number, value: string, back: string, text?: string) => rules.push({ cols: [i, i + 1], formula: `=$${letter(i)}${row}="${value}"`, back, text });
  const transfer = (i: number) => { is(i, "PENDING DOCS", "#A64D79", "#FFFFFF"); is(i, "FOR SUBMISSION", "#3D85C6", "#FFFFFF"); is(i, "LTO", "#B4A7D6"); for (const s of ["TRANSFERRED", "FINANCING"]) is(i, s, "#5A3286", "#D9D2E9"); };
  if (t.kind === "month") {
    const done = `$${letter(MONTH.transfer)}${row}`; // finished or handed over: the whole row is gray, as in the owner's own bible
    rules.push({ cols: [0, MONTH_COLUMNS.length], formula: `=OR(${done}="TRANSFERRED",${done}="FINANCING",${done}="C/O BUYER")`, back: "#666666" });
    transfer(MONTH.transfer);
    rules.push({ cols: [MONTH.batch, MONTH.batch + 1], formula: `=REGEXMATCH(TO_TEXT($${letter(MONTH.batch)}${row}),"(?i)LACKING|NO DOCS")`, back: "#EA9999" });
  } else if (t.kind === "docs" || t.kind === "inventory") {
    const shift = t.kind === "docs" ? 0 : 1;
    transfer(DOCS.paper - shift);
    if (t.kind === "docs") rules.push({ cols: [0, DOCS_COLUMNS.length], formula: `=$${letter(DOCS.status)}${row}="SOLD"`, back: "#999999" });
    is(DOCS.complete - shift, "COMPLETE", "#B6D9B5"); is(DOCS.complete - shift, "NOT YET", "#F4CCCC");
    rules.unshift(...addedColors(t));
  }
  return addColors(t, rules);
}

const headerCell = (c: Column, kind: Tab["kind"]) => ({ ...valueOf(c.header), userEnteredFormat: { ...(c.who === "gap" ? {} : { backgroundColor: rgb(c.who === "officer" ? OFFICER : APP) }), horizontalAlignment: "CENTER", verticalAlignment: "MIDDLE", wrapStrategy: "WRAP", textFormat: { fontFamily: FONT[kind], fontSize: 9, bold: true, foregroundColor: rgb("#FFFFFF") } } });
const widthRequest = (t: Tab, c: Column, i: number): Request => ({ updateDimensionProperties: { range: { sheetId: t.sheetId, dimension: "COLUMNS", startIndex: i, endIndex: i + 1 }, properties: { pixelSize: c.width, hiddenByUser: (t.kind === "docs" && (i === DOCS.id || i === DOCS.wrote)) || (t.kind === "month" && (i === MONTH.id || i === MONTH.link)) }, fields: "pixelSize,hiddenByUser" } });

/** Makes the tabs that are missing, with their headers, formats, dropdowns and colors, then every formula that names a tab (a tab made again broke the old ones). */
export function setupRequests(missing: Tab[], names: Names): Request[] {
  if (!missing.length) return [];
  const make = missing.map((t): Request => ({ addSheet: { properties: { sheetId: t.sheetId, title: t.title, hidden: t.kind === "link", gridProperties: { rowCount: t.rows, columnCount: columnsOf(t.kind).length, frozenRowCount: headRows(t.kind), frozenColumnCount: t.kind === "docs" ? 5 : t.kind === "month" ? 8 : 0 } } } }));
  const look = missing.flatMap((t): Request[] => {
    const cols = columnsOf(t.kind), head = headRows(t.kind), n = cols.length;
    const out: Request[] = [
      { updateCells: { range: range(t.sheetId, head - 1, head, 0, n), rows: [{ values: cols.map((c) => headerCell(c, t.kind)) }], fields: "userEnteredValue,userEnteredFormat" } },
      ...cols.map((c, i) => widthRequest(t, c, i)),
      ...bodyRequests(t, head), ...colorRequests(t),
    ];
    if (head === 2) out.push({ updateCells: { range: range(t.sheetId, 0, 1, 0, n), rows: [{ values: cols.map((_, i) => ({ ...(i === (t.kind === "docs" ? 1 : 0) ? valueOf(t.kind === "docs" ? `GOLD ACES · ${t.title}` : "GOLD ACES · CARS NOT SOLD (view only: type on the DOCS tab)") : {}), userEnteredFormat: { backgroundColor: rgb("#000000"), textFormat: { fontFamily: FONT[t.kind], fontSize: 12, bold: true, foregroundColor: rgb("#FFFFFF") } } })) }], fields: "userEnteredValue,userEnteredFormat" } });
    // a filter on the header; the other tabs fill themselves, so typing on one asks first (it would break its formula)
    out.push(t.kind === "docs" || t.kind === "month" ? { setBasicFilter: { filter: { range: range(t.sheetId, head - 1, undefined, 0, n) } } } : { addProtectedRange: { protectedRange: { range: { sheetId: t.sheetId }, warningOnly: true, description: "Filled by formulas" } } });
    return out;
  });
  const formula = (t: Tab, row: number, c: number, f: string): Request => writeRequest({ tab: t.key, row, col: c, values: [{ formula: f }] });
  const views = TABS.flatMap((t): Request[] => {
    if (t.kind === "inventory" || t.kind === "done" || t.kind === "link") return [formula(t, headRows(t.kind), 0, viewFormula(t.kind, names))];
    if (t.kind !== "summary") return [];
    return [
      ...TRANSFER_STATUSES.map((s, i) => writeRequest({ tab: t.key, row: 1 + i, col: 0, values: [s, ...MONTH_TABS.map((m) => ({ formula: `=COUNTIF(${q(names[m.key])}$${letter(MONTH.transfer)}$2:$${letter(MONTH.transfer)},$A${2 + i})` }))] })),
      writeRequest({ tab: t.key, row: 1 + TRANSFER_STATUSES.length, col: 0, values: ["TOTAL", ...MONTHS.map((_, i) => ({ formula: `=SUM(${letter(i + 1)}2:${letter(i + 1)}${1 + TRANSFER_STATUSES.length})` }))] }),
    ];
  });
  return [...make, ...look, ...views];
}

/** DOCS as the app counts its columns, found by their headings wherever the owner put them (cells of other columns come after), and its writes as the tab has
 *  them. Throws when a column a row cannot do without is gone. shortcut: a tab made again or grown past 2000 rows has the app's own order of columns. */
export function followDocs(have: unknown[][]): { rows: unknown[][]; toSheet: (w: Write) => Write[] } {
  const at = locate(DOCS_COLUMNS.map((c) => c.header), have[1] ?? []);
  const lost = at[DOCS.id] !== 0 ? DOCS.id : [DOCS.plate, DOCS.status, DOCS.wrote].find((i) => at[i] < 0);
  if (lost !== undefined) throw new Error(`the ${TAB.docs.title} tab has no ${DOCS_COLUMNS[lost].header} column where the app can find it: nothing written`);
  return {
    rows: have.map((r) => [...at.map((n) => (n < 0 ? "" : r[n] ?? "")), ...r.filter((_, n) => !at.includes(n))]),
    toSheet: (w) => w.values.flatMap((v, i) => (at[w.col + i] < 0 ? [] : [{ ...w, col: at[w.col + i], values: [v] }])),
  };
}

/** More rows at the bottom of a full tab, with its formats and dropdowns. INVENTORY shows the DOCS rows, so it grows with it. */
export function growRequests(key: string, rowCounts: Record<string, number>, needed: number): Request[] {
  const have = rowCounts[key];
  if (needed <= have) return [];
  const length = needed - have + 200;
  return [TAB[key], ...(key === "docs" ? [TAB.inventory] : [])].flatMap((t): Request[] => [{ appendDimension: { sheetId: t.sheetId, dimension: "ROWS", length } }, ...bodyRequests(t, rowCounts[t.key])]);
}

/** Null when the app's columns stand where it expects them; else what moved. Any heading may be renamed: a column
 *  moved when its own heading now stands over another one. The hidden columns are never renamed: without theirs, someone else's column stands there. */
export function headerProblem(t: Tab, header: unknown[]): string | null {
  const now = Array.from(header, (h) => String(h ?? "").trim().toUpperCase()), hidden = ["APP WROTE", "LINK ID"];
  const i = columnsOf(t.kind).findIndex((c, n) => c.who !== "officer" && c.who !== "gap" && now[n] !== c.header.toUpperCase() && (c.who === "id" || hidden.includes(c.header) || now.includes(c.header.toUpperCase())));
  return i < 0 ? null : `the ${t.title} tab's columns moved: the app expects ${columnsOf(t.kind)[i].header} in column ${letter(i)}`;
}
