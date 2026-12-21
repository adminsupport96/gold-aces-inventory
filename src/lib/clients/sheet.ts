import "server-only";
import { after } from "next/server";
import { cells, sheetsCall } from "@/lib/google/sheets";
import { listBuyers, type BuyerRow } from "@/lib/buyers/server";
import { listSellers, type SellerRow } from "@/lib/docs/sellers";

// The clients sheet (CLIENTS_SHEET_ID, 21 Dec 2026): its Buyers and Sellers tabs show what the app's database holds. The database is the
// truth: each write puts every buyer and every seller on their tab, so a cell typed on the sheet is replaced the next time.
// Written after a buyer is registered or a seller's details are saved, and by the 5-minute sync run (writeClientsSheet).

const id = () => process.env.CLIENTS_SHEET_ID?.trim() || "";
export const clientsSheetOn = () => Boolean(id());

export const BUYER_HEADER = ["FULL NAME", "MOBILE", "EMAIL", "ADDRESS", "BIRTHDAY", "ID TYPE", "ID NO", "PROMOTIONS", "REGISTERED", "REGISTERED BY", "DEALS"];
export const SELLER_HEADER = ["PLATE", "CAR", "NAME (CR OWNER)", "ADDRESS", "ID TYPE", "ID NO", "ID EXPIRES", "CONTACT", "EMAIL", "ARRIVED"];

/** The Buyers tab, header first, newest buyer first. */
export const buyerRows = (rows: BuyerRow[]): string[][] => [BUYER_HEADER, ...rows.map((b) => [
  b.fullName, b.mobile, b.email, b.address, b.birthday ?? "", b.idType ?? "", b.idNo ?? "", b.promoOk ? "YES" : "NO", b.createdAt.slice(0, 10), b.createdByName ?? "", b.deals.map((d) => d.dealNo).join(", "),
])];

/** The Sellers tab, header first, newest arrival first: one row per car (its registered owner). */
export const sellerRows = (rows: SellerRow[]): string[][] => [SELLER_HEADER, ...rows.map((s) => [
  s.plate, s.car, s.name, s.address ?? "", s.idType ?? "", s.idNo ?? "", s.idExpiry ?? "", s.contact ?? "", s.email ?? "", s.arrived ?? "",
])];

/** The tab's own name in the sheet ("buyers" finds "Buyers"); a missing tab is added. */
async function tabNamed(name: string): Promise<string> {
  const titles = ((await sheetsCall(id(), "?fields=sheets.properties.title")).sheets ?? []).map((s: { properties: { title: string } }) => s.properties.title) as string[];
  const found = titles.find((t) => t.trim().toLowerCase() === name.toLowerCase());
  if (found) return found;
  await sheetsCall(id(), ":batchUpdate", { method: "POST", body: JSON.stringify({ requests: [{ addSheet: { properties: { title: name } } }] }) });
  return name;
}

/** Writes the rows from A1, then empties what is below them (a buyer or seller that left). */
async function writeTab(name: string, values: string[][]): Promise<void> {
  const tab = await tabNamed(name);
  await sheetsCall(id(), `/values/${cells(tab, "A1")}?valueInputOption=RAW`, { method: "PUT", body: JSON.stringify({ values }) });
  await sheetsCall(id(), `/values/${cells(tab, `A${values.length + 1}:Z`)}:clear`, { method: "POST", body: "{}" });
}

let running: Promise<{ buyers: number; sellers: number } | null> | null = null;
/** Puts every buyer and seller on the clients sheet; null when it is not set up. One write at a time: a second call joins the running one. */
export function writeClientsSheet(): Promise<{ buyers: number; sellers: number } | null> {
  if (!clientsSheetOn()) return Promise.resolve(null);
  running ??= (async () => {
    const [buyers, sellers] = await Promise.all([listBuyers(), listSellers()]);
    await writeTab("Buyers", buyerRows(buyers));
    await writeTab("Sellers", sellerRows(sellers));
    return { buyers: buyers.length, sellers: sellers.length };
  })().finally(() => { running = null; });
  return running;
}

/** After the answer is sent: the clients sheet follows a change (a failure is logged; the 5-minute run writes it again). */
export function refreshClientsSheet(): void {
  if (clientsSheetOn()) after(() => writeClientsSheet().then(() => undefined, (e) => console.error(`[clients sheet] ${e instanceof Error ? e.message : "unknown"}`)));
}
