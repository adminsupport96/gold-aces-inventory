import { redirect } from "next/navigation";
import { requireModule } from "@/lib/auth";

/** The Dashboard is its Buy tab (Sell and Payments read Google Sheets and were removed, 7 Dec 2026). */
export default async function DashboardPage() {
  await requireModule("dash_buy");
  redirect("/dashboard/buy");
}
