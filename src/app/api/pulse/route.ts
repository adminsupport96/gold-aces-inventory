import { createHash } from "node:crypto";
import { after } from "next/server";
import { docsDb } from "@/lib/docsbible/review-server";
import { runScheduledFromPage } from "@/lib/notify/schedule";
import { createClient } from "@/lib/supabase/server";

/**
 * A tiny "has anything changed?" check, so screens refresh when (and only when) a receipt, deal, sale or sale payment changed (Deals and Reminders read the sales), within seconds, without
 * every open tab re-reading everything on a timer. It returns a short fingerprint; the browser compares it with the last one.
 */
export async function GET() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return Response.json({ error: "Not logged in" }, { status: 401 });

  after(() => runScheduledFromPage()); // the Telegram messages that are due
  const head = { count: "exact" as const, head: true };
  // the sales and their payments are read by the server only (their count and latest change, sent back as a hash); the payments are no longer written, so their count is enough
  const db = docsDb();
  const [pending, approved, rejected, voided, deals, lastReview, lastSubmit, lastDeal, sales, lastSale, pays] = await Promise.all([
    supabase.from("receipts").select("id", head).eq("status", "pending"),
    supabase.from("receipts").select("id", head).eq("status", "approved"),
    supabase.from("receipts").select("id", head).eq("status", "rejected"),
    supabase.from("receipts").select("id", head).eq("status", "void"),
    supabase.from("deals").select("id", head),
    supabase.from("receipts").select("reviewed_at").not("reviewed_at", "is", null).order("reviewed_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("receipts").select("submitted_at").order("submitted_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("deals").select("updated_at").order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("car_sales").select("id", head),
    db.from("car_sales").select("updated_at").order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("car_sale_payments").select("id", head),
  ]);
  const raw = [pending.count, approved.count, rejected.count, voided.count, deals.count, lastReview.data?.reviewed_at, lastSubmit.data?.submitted_at, lastDeal.data?.updated_at,
    sales.count, lastSale.data?.updated_at, pays.count].join("|");
  const v = createHash("sha1").update(raw).digest("hex").slice(0, 16);
  return Response.json({ v }, { headers: { "Cache-Control": "no-store" } });
}
