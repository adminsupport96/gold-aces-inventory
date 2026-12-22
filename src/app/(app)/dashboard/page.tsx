import { redirect } from "next/navigation";
import { requireModule } from "@/lib/auth";
import { SWITCHED_OFF } from "@/lib/features";

/** The Dashboard is its Buy tab (Sell and Payments read Google Sheets and were removed, 7 Dec 2026). */
export default async function DashboardPage() {
  if (SWITCHED_OFF.includes("dash_buy")) redirect("/"); // an old bookmark
  await requireModule("dash_buy");
  redirect("/dashboard/buy");
}
