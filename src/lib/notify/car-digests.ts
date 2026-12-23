import "server-only";
import { createHash } from "node:crypto";
import { listCarRows } from "@/lib/docs/data";
import { DOC_LABELS, REQUIRED_BY_CASE } from "@/lib/docs/types";
import { priceListSheetOn, priceListTestMode, readPriceListValues } from "@/lib/pricelist/sheet";
import { DOCS_CHECK_FROM, sheetCars } from "@/lib/pricelist/sheet-rows";
import { allRows } from "@/lib/supabase/select-all";
import { digestText, threeDays, type DigestItem } from "./digests";
import { appUrl, isTestMessage, notify } from "./index";
import { notifyDb } from "./store";

// Two messages about the cars in stock (23 Dec 2026): what papers they lack (the whole Buying team, every 3 days) and which became For repair.

export interface StockCar { plate_no: string; plate_display: string | null; year_model: string | null; make: string | null; model_variant: string | null; arrival_date: string | null; stock_state: string | null; stock_note: string | null }
interface Papers { plate: string; files: number; lacking: string[] }

const titleOf = (c: StockCar) => `${c.plate_display ?? c.plate_no} · ${[c.year_model, c.make, c.model_variant].filter(Boolean).join(" ")}`;

/** The unsold cars lacking a paper Buying must collect, the longest here first. The older stock whose papers were never put in the app is left out:
 *  a car counts when it arrived from DOCS_CHECK_FROM on or has a photo in the app. */
export function lackingItems(cars: StockCar[], papers: Papers[]): DigestItem[] {
  const of = new Map(papers.map((p) => [p.plate, p]));
  return cars
    .filter((c) => c.stock_state !== "Sold" && ((c.arrival_date ?? "") >= DOCS_CHECK_FROM || !!of.get(c.plate_no)?.files))
    .sort((a, b) => (a.arrival_date ?? "").localeCompare(b.arrival_date ?? ""))
    .map((c) => ({ title: titleOf(c), lacking: of.get(c.plate_no)?.lacking ?? REQUIRED_BY_CASE.clean.map((t) => DOC_LABELS[t]) })) // no folder yet: no paper at all
    .filter((x) => x.lacking.length > 0)
    .map((x) => ({ title: x.title, detail: `Lacking: ${x.lacking.join(", ")}` }));
}

async function stock(): Promise<StockCar[]> {
  const { data, error } = await allRows<StockCar>((from, to) => notifyDb().from("docs_units_current").select("plate_no, plate_display, year_model, make, model_variant, arrival_date, stock_state, stock_note").eq("in_stock", true).order("id").range(from, to));
  if (error || !data) throw new Error(`The cars could not be read: ${error?.message ?? "no answer"}`);
  return data.filter((c) => !isTestMessage(c.plate_no)); // a browser test's car would send the whole list to the Super Admin only
}

/** Everyone in Buying, every 3 days: each car and the papers it lacks. */
export async function lackingDocs(today: string) {
  const text = digestText("📄 Cars lacking documents", today, lackingItems(await stock(), await listCarRows()), appUrl("/documents"));
  return text ? notify({ category: "docs_lacking", dedupe: `docs-lacking:${threeDays(today)}`, text }) : { sent: 0 };
}

const SEEN = "for_repair"; // its row in repair_bot_kv: the cars that were For repair at the last run

/** The Admins and both managers, once per car: it became For repair since the last run (in the app, or A = 0 on PRICELIST). The first run only remembers. */
export async function newForRepair(today: string) {
  const db = notifyDb();
  const cars = new Map((await stock()).filter((c) => c.stock_state === "For repair").map((c) => [c.plate_no, { title: titleOf(c), detail: c.stock_note || "No note yet." }]));
  const sheet = priceListSheetOn() && !priceListTestMode(); // a test sheet tells no one
  if (sheet) for (const c of sheetCars(await readPriceListValues(), today, [])) if (c.availability === "repair") cars.set(c.plate, { title: `${c.plateDisplay} · ${[c.year, c.make].filter(Boolean).join(" ")}`, detail: c.remarks || "No note yet." });

  const { data, error } = await db.from("repair_bot_kv").select("value").eq("key", SEEN).maybeSingle();
  if (error) throw new Error(error.message);
  const before = data ? (JSON.parse(String(data.value)) as { sheet: boolean; plates: string[] }) : null;
  const plates = [...cars.keys()].sort();
  const known = before?.sheet === sheet ? before.plates : null; // the sheet was just switched on or off: start again, without telling its whole list
  const fresh = known ? plates.filter((p) => !known.includes(p)) : [];
  const text = digestText("🔧 Now for repair", today, fresh.map((p) => cars.get(p)!), appUrl("/cars"));
  const told = text ? await notify({ category: "for_repair", dedupe: `for-repair:${today}:${createHash("sha1").update(fresh.join()).digest("hex").slice(0, 12)}`, text }) : { sent: 0 };
  if (!known || known.join() !== plates.join()) {
    const saved = await db.from("repair_bot_kv").upsert({ key: SEEN, value: JSON.stringify({ sheet, plates }) });
    if (saved.error) throw new Error(saved.error.message);
  }
  return told;
}
