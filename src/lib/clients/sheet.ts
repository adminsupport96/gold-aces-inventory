import "server-only";
import { after } from "next/server";
import { locate } from "@/lib/google/headings";
import { cells, sheetsCall } from "@/lib/google/sheets";
import { listBuyers, type BuyerRow } from "@/lib/buyers/server";
import { listSellers, type SellerRow } from "@/lib/docs/sellers";

// The clients sheet (CLIENTS_SHEET_ID, 21 Dec 2026): its Buyers and Sellers tabs show what the app's database holds. The database is the
// truth: each write puts every buyer and every seller on their tab, so a cell typed on the sheet is replaced the next time.
// The headings are the owner's (29 Dec 2026): columns are found by heading, a moved one is followed, one taken out is left out, one added is not touched.
// Written after a buyer is registered or a seller's details are saved, when any car data changed (clientsSheetCatchUp, asked by the open pages: an
// OR/CR check fills the CR owner and address, a car is cleared), and by the 5-minute sync run where there is one (Vercel has none).

const id = () => process.env.CLIENTS_SHEET_ID?.trim() || "";
export const clientsSheetOn = () => Boolean(id());

export const BUYER_HEADER = ["DATE SOLD", "PLATE", "YM", "MAKE & MODEL", "FULL NAME", "MOBILE", "EMAIL", "ADDRESS", "BIRTHDAY", "ID TYPE", "ID NO", "PROMOTIONS", "REGISTERED", "REGISTERED BY", "DEALS"];
export const SELLER_HEADER = ["DATE ARRIVED", "PLATE", "YM", "MAKE & MODEL", "SELLER", "OWNER (ON THE CR)", "OWNER'S ADDRESS", "OWNER'S ID TYPE", "OWNER'S ID NO", "OWNER'S ID EXPIRES", "CONTACT", "EMAIL", "ARRIVED"];

/** The Buyers tab, header first, newest buyer first. */
export const buyerRows = (rows: BuyerRow[]): string[][] => [BUYER_HEADER, ...rows.map((b) => [
  b.sold?.on ?? "", ...(["plate", "year", "model"] as const).map((k) => (b.sold?.cars ?? []).map((c) => c[k]).filter(Boolean).join(", ")), b.fullName, b.mobile, b.email, b.address, b.birthday ?? "", b.idType ?? "", b.idNo ?? "", b.promoOk ? "YES" : "NO", b.createdAt.slice(0, 10), b.createdByName ?? "", b.deals.map((d) => d.dealNo).join(", "),
])];

/** The Sellers tab, header first, newest arrival first: one row per car, and one more for a co-owner. */
export const sellerRows = (rows: SellerRow[]): string[][] => [SELLER_HEADER, ...rows.map((s) => [
  s.arrived ?? "", s.plate, s.year, s.model, s.name, s.owner, s.address ?? "", s.idType ?? "", s.idNo ?? "", s.idExpiry ?? "", s.contact ?? "", s.email ?? "", s.arrived ?? "",
])];

/** The tab's own name in the sheet ("buyers" finds "Buyers"); a missing tab is added. */
async function tabNamed(name: string): Promise<string> {
  const titles = ((await sheetsCall(id(), "?fields=sheets.properties.title")).sheets ?? []).map((s: { properties: { title: string } }) => s.properties.title) as string[];
  const found = titles.find((t) => t.trim().toLowerCase() === name.toLowerCase());
  if (found) return found;
  await sheetsCall(id(), ":batchUpdate", { method: "POST", body: JSON.stringify({ requests: [{ addSheet: { properties: { title: name } } }] }) });
  return name;
}

/** Writes the rows under the headings as they stand (an empty tab gets the app's), then empties what is below them (a buyer or seller that left). */
async function writeTab(name: string, values: string[][]): Promise<void> {
  const tab = await tabNamed(name);
  const head = (await sheetsCall(id(), `/values/${cells(tab, "1:1")}`)).values?.[0] ?? [];
  if (!head.some((h) => String(h).trim())) await sheetsCall(id(), `/values/${cells(tab, "A1")}?valueInputOption=RAW`, { method: "PUT", body: JSON.stringify({ values }) });
  else {
    const at = locate(values[0], head);
    if (at.every((n) => n < 0)) throw new Error(`the ${name} tab has none of the app's headings: nothing written`);
    // null leaves a cell as it is: a column the owner added
    const rows = values.slice(1).map((r) => head.map((_, c) => { const i = at.indexOf(c); return i < 0 ? null : r[i]; }));
    if (rows.length) await sheetsCall(id(), `/values/${cells(tab, "A2")}?valueInputOption=RAW`, { method: "PUT", body: JSON.stringify({ values: rows }) });
  }
  await sheetsCall(id(), `/values/${cells(tab, `A${values.length + 1}:Z`)}:clear`, { method: "POST", body: "{}" });
}

let running: Promise<{ buyers: number; sellers: number } | null> | null = null;
let written = "";
/** Puts every buyer and seller on the clients sheet; null when it is not set up. One write at a time: a second call joins the running one.
 *  `onlyNew`: nothing is written when this server already wrote the same rows. */
export function writeClientsSheet(onlyNew = false): Promise<{ buyers: number; sellers: number } | null> {
  if (!clientsSheetOn()) return Promise.resolve(null);
  running ??= (async () => {
    const [buyers, sellers] = await Promise.all([listBuyers(), listSellers()]);
    const tabs = [buyerRows(buyers), sellerRows(sellers)], now = JSON.stringify(tabs);
    if (!onlyNew || now !== written) {
      await writeTab("Buyers", tabs[0]);
      await writeTab("Sellers", tabs[1]);
      written = now;
    }
    return { buyers: buyers.length, sellers: sellers.length };
  })().finally(() => { running = null; });
  return running;
}

let caughtUp: string | null = null;
/** The clients sheet follows any change of the car data (`version`: carDataVersion). A new server writes it once. A failure is tried again at the next ask. */
export async function clientsSheetCatchUp(version: string | null): Promise<void> {
  if (!clientsSheetOn() || !version || version === caughtUp) return;
  caughtUp = version;
  await writeClientsSheet(true).catch((e) => { caughtUp = null; console.error(`[clients sheet] ${e instanceof Error ? e.message : "unknown"}`); });
}

/** After the answer is sent: the clients sheet follows a change (a failure is logged; the next change writes it again). */
export function refreshClientsSheet(): void {
  if (clientsSheetOn()) after(() => writeClientsSheet().then(() => undefined, (e) => console.error(`[clients sheet] ${e instanceof Error ? e.message : "unknown"}`)));
}
