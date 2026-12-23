import { Suspense } from "react";
import { Clock, Landmark, Wallet } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { StatCard } from "@/components/shared/stat-card";
import { requireModule } from "@/lib/auth";
import { loadBodies } from "@/lib/cars/bodies";
import { getSettings } from "@/lib/data";
import { saleStatus } from "@/lib/sales/money";
import { loadSales } from "@/lib/sales/read";
import { manilaToday, daysBetween } from "@/lib/dates";
import { formatPeso } from "@/lib/rules/money";
import { DealsBoard, type BoardDeal } from "./deals-board";

export default function DealsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Deals"
        description="Every sale, its payments and what is still owed."
      />
      <Suspense fallback={<PageSkeleton />}><Content /></Suspense>
    </div>
  );
}

async function Content() {
  await requireModule("deals");
  const today = manilaToday();
  const [sales, bodies] = await Promise.all([getSettings().then((s) => loadSales(s.reminders.balanceDays)), loadBodies()]);
  const rows: (BoardDeal & { loan: number })[] = sales.map((d) => ({
    id: d.id, href: `/documents/${d.plate}?tab=sale`, dealNo: d.arNos.length ? `AR ${d.arNos.join(", ")}` : "No AR yet", unitName: d.carName, plates: d.plate, body: bodies.get(d.plate) ?? "", buyerName: d.buyer || "No buyer", createdByName: d.sales,
    saleType: d.financed ? "financing" : "cash", institution: d.lender, price: d.price, received: d.received, balance: d.balance, dueDate: d.dueDate, dueText: null,
    lieuText: d.lieu > 0 ? `${formatPeso(d.lieu)} in lieu of docs${d.lieuStatus ? ` · ${d.lieuStatus}` : ""}` : null,
    status: saleStatus(d, today), receiptCount: d.paymentCount, loan: d.loan, month: d.firstPaid ? d.firstPaid.slice(0, 7) : null,
    searchText: `${d.carName} ${d.plate} ${d.buyer} ${d.sales} ${d.lender ?? ""} ${d.arNos.join(" ")}${d.lieu > 0 ? " in lieu" : ""}`.toLowerCase(),
  }));
  const owe = rows.filter((r) => r.status !== "cancelled" && r.balance > 0);
  const overdue = rows.filter((r) => r.status === "overdue");
  const waiting = rows.filter((r) => r.status === "lender");
  const late = (lo: number, hi: number) => overdue.filter((r) => { const n = daysBetween(r.dueDate!, today); return n >= lo && n <= hi; }).reduce((s, r) => s + r.balance, 0);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard icon={<Wallet />} tint="bg-blue-600" label="Still to collect" value={formatPeso(owe.reduce((n, r) => n + r.balance, 0))} sub={`${owe.length} open ${owe.length === 1 ? "deal" : "deals"}`} />
        <StatCard icon={<Clock />} tint="bg-red-600" label="Overdue" value={formatPeso(overdue.reduce((n, r) => n + r.balance, 0))} tone={overdue.length ? "text-destructive" : ""} sub={!overdue.length ? "Nobody is late" : `${overdue.length} ${overdue.length === 1 ? "deal" : "deals"} · 1–30 days ${formatPeso(late(1, 30))} · 31–60 ${formatPeso(late(31, 60))} · 60+ ${formatPeso(late(61, 99999))}`} />
        <StatCard icon={<Landmark />} tint="bg-teal-600" label="Waiting for the lender" value={waiting.length} sub={`${formatPeso(waiting.reduce((n, r) => n + r.loan, 0))} in loans not released`} />
      </div>
      <DealsBoard deals={rows} today={today} />
    </>
  );
}
