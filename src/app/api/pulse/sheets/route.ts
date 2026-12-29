import { createHash } from "node:crypto";
import { after } from "next/server";
import { mirrorIfSheetChanged } from "@/lib/pricelist/mirror";
import { saveDailyCopyOnce } from "@/lib/docsbible/export-server";
import { carDataVersion } from "@/lib/cars/read";
import { bibleSheetCatchUp } from "@/lib/bible/sheet";
import { clientsSheetCatchUp } from "@/lib/clients/sheet";
import { sheetModified } from "@/lib/google/sheets";
import { runScheduledFromPage } from "@/lib/notify/schedule";
import { createClient } from "@/lib/supabase/server";

/**
 * "Has anything changed?" for the pages that show the Google Sheets (Car Inventory, Car documents, Sold units, New cars to price): when each
 * sheet was last edited (any tab, by anyone) and where the app's car data stands. The browser asks every few seconds and reloads on a change.
 */
export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return Response.json({ error: "Not logged in" }, { status: 401 });
  const ids = [process.env.PRICELIST_SHEET_ID, process.env.SOLD_SHEET_ID].map((x) => x?.trim()).filter((x): x is string => !!x);
  const [cars, ...sheets] = await Promise.all([carDataVersion().catch(() => null), ...ids.map((id) => sheetModified(id).catch(() => null))]);
  after(mirrorIfSheetChanged); // the sheet was edited: bring the app's copies of its details in line (the next ask then sees the change)
  after(() => clientsSheetCatchUp(cars)); // the Buyers and Sellers tabs of the clients sheet
  // the 2027 masterfile; its own sheet too: a paper picked there is saved on the car
  after(async () => bibleSheetCatchUp(cars && [cars, ...sheets, process.env.CLIENTS_SHEET_ID?.trim() ? await sheetModified(process.env.CLIENTS_SHEET_ID.trim()).catch(() => null) : ""].join("|")));
  after(saveDailyCopyOnce); // the cars' daily backup (Car documents → Saved copies), once a day
  after(() => runScheduledFromPage()); // the Telegram messages that are due
  const marketing = new URL(request.url).searchParams.has("home") ? process.env.PASULOD_SHEET_ID?.trim() : undefined; // the Sales dashboards only
  const calls = marketing ? await sheetModified(marketing).catch(() => null) : "";
  const v = createHash("sha1").update([cars, ...sheets, calls].join("|")).digest("hex").slice(0, 16);
  return Response.json({ v }, { headers: { "Cache-Control": "no-store" } });
}
