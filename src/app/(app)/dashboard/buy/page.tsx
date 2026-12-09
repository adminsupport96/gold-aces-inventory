import { Suspense } from "react";
import Link from "next/link";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireModule } from "@/lib/auth";
import { formatDate, manilaToday } from "@/lib/dates";
import { getSettings } from "@/lib/data";
import { goalFor } from "@/lib/deal/settings";
import { buildStockDashboard, STATE_ORDER } from "@/lib/dashboard/stock";
import { loadStockCars } from "@/lib/dashboard/stock-server";
import { seesBuyingPrice } from "@/lib/roles";
import { Empty, Grid, peso, Section, Stat } from "../parts";

export const metadata = { title: "Dashboard: Buy" };

// Gold Aces' own records (7 Dec 2026): the cars in the database, as added in Add a car and kept in Car Inventory. No Google Sheet.

const STATE_LABEL: Record<string, string> = { Onhand: "On hand" };
const stateName = (s: string) => STATE_LABEL[s] ?? s;
const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

export default function BuyDashboardPage() {
  return <Suspense fallback={<PageSkeleton />}><Content /></Suspense>;
}

async function Content() {
  const user = await requireModule("dash_buy");
  const buying = seesBuyingPrice(user.role); // what Gold Aces paid: Super Admin, Admin and Buying only
  const [settings, cars] = await Promise.all([getSettings(), loadStockCars(buying)]);
  const today = manilaToday();
  const d = buildStockDashboard(cars, today, goalFor(settings.dashboard, today.slice(0, 7), "buy"));
  const n = d.boughtThisMonth.length;
  const paidTyped = d.boughtThisMonth.filter((c) => c.bought !== null).length;
  const states = STATE_ORDER.filter((s) => d.bodies.some((b) => b.byState[s]));
  const top = Math.max(1, ...d.months.map((m) => m.cars));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat href="#this-month" label="Bought this month" value={`${n}/${d.goal}`} sub={`${Math.round((n / d.goal) * 100)}% of the goal`} />
        <Stat label="In stock" value={String(d.inStock)} sub={d.byState.map((s) => `${s.cars} ${stateName(s.state).toLowerCase()}`).join(" · ")} />
        <Stat label="Stock value" value={peso(d.stockValue)} sub={`at the asking price${d.unpriced ? ` · ${d.unpriced} not priced yet` : ""}`} />
        <Stat href="#oldest" label="Days in stock" value={d.avgDays === null ? "—" : `${d.avgDays} avg`} sub={`${d.over60} ${d.over60 === 1 ? "car" : "cars"} over 60 days`} tone={d.over60 ? "text-amber-700 dark:text-amber-300" : undefined} />
      </div>

      <Section id="this-month" title={`Bought in ${monthName(d.month)}`} count={n} hint={buying ? `By the date each car arrived. Buying price typed for ${paidTyped} of ${n}${paidTyped ? `: ${peso(d.spentThisMonth)} paid` : ""}.` : "By the date each car arrived."}>
        {n === 0 ? <Empty>No car arrived this month yet. Cars come in through <Link className="underline underline-offset-2" href="/documents/add">Add a car</Link>.</Empty> : (
          <Grid head={["Arrived", "Car", "Plate", "Bought from", ...(buying ? ["Buying price"] : []), "Asking price", "State"]} right={buying ? [4, 5] : [4]}
            rows={d.boughtThisMonth.map((c) => [c.arrived ? formatDate(c.arrived) : "—", c.name || "—", <span key="p" className="font-mono text-xs">{c.plate}</span>, c.source ?? "—", ...(buying ? [peso(c.bought)] : []), peso(c.price), stateName(c.state ?? "Onhand")])} />
        )}
      </Section>

      <Section title="Cars bought per month" hint={`The last 12 months, by arrival date. "Still here" counts the ones not sold yet.`}>
        <Grid head={["Month", "Cars", "", "Still here", ...(buying ? ["Paid (typed)"] : [])]} right={buying ? [1, 3, 4] : [1, 3]}
          rows={d.months.map((m) => [monthName(m.month), String(m.cars),
            <span key="bar" className="block h-2 min-w-24 rounded-full bg-muted"><span className="block h-2 rounded-full bg-primary" style={{ width: `${(m.cars / top) * 100}%` }} /></span>,
            String(m.stillHere), ...(buying ? [m.priced ? `${peso(m.spent)} (${m.priced})` : "—"] : [])])} />
      </Section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title={`Where they came from, ${today.slice(0, 4)}`} hint="This year's cars by buying source (set in Add a car).">
          {d.sources.length === 0 ? <Empty>No car arrived this year yet.</Empty> : <Grid head={["Source", "Cars"]} right={[1]} rows={d.sources.map((s) => [s.source, String(s.cars)])} />}
        </Section>
        <Section title="Stock by body type" hint="The cars Gold Aces has now, by state.">
          {d.bodies.length === 0 ? <Empty>No car in stock.</Empty> : (
            <Grid head={["Body type", ...states.map(stateName), "Total"]} right={[...states.map((_, i) => i + 1), states.length + 1]}
              rows={d.bodies.map((b) => [b.body, ...states.map((s) => String(b.byState[s] ?? 0)), String(b.total)])} />
          )}
        </Section>
      </div>

      <Section id="oldest" title="Longest in stock" count={d.oldest.length} hint="The ten cars that have waited longest since they arrived.">
        {d.oldest.length === 0 ? <Empty>No car with an arrival date in stock.</Empty> : (
          <Grid head={["Car", "Plate", "Arrived", "Days", "Asking price", "State"]} right={[3, 4]}
            rows={d.oldest.map((c) => [c.name || "—", <span key="p" className="font-mono text-xs">{c.plate}</span>, c.arrived ? formatDate(c.arrived) : "—", String(c.days), peso(c.price), stateName(c.state ?? "Onhand")])} />
        )}
      </Section>
    </div>
  );
}
