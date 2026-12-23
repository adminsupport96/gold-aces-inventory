import { Suspense } from "react";
import { featureOn } from "@/lib/features";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireModule } from "@/lib/auth";
import { salespeopleNames } from "@/lib/deal/salespeople";
import { changesUnits, isSalesRole, seesSales } from "@/lib/roles";
import { getDeal, getSettings, listDeals, receiptsOfDeal, upcomingReceiptNo } from "@/lib/data";
import { manilaToday } from "@/lib/dates";
import { paymentsAgain } from "@/lib/deal/payments";
import { registerCarsOffTheList } from "@/lib/deal/cars";
import { inventory } from "@/lib/inventory";
import { withYear } from "@/lib/inventory/year";
import { normalizePlate } from "@/lib/rules/plate";
import { param } from "@/lib/search";
import { ReceiptForm, type ChangeDeal, type ContinueDeal, type LiveDeal } from "./receipt-form";
import type { InvUnit } from "./inventory-picker";

export default function NewReceiptPage({ searchParams }: PageProps<"/new">) {
  return (
    <div className="space-y-6">
      <PageHeader title="Sell a car" description="Five short steps. A saved receipt is final." />
      <Suspense fallback={<PageSkeleton />}><Content searchParams={searchParams} /></Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/new">["searchParams"] }) {
  const user = await requireModule("new");
  const asked = await searchParams, changing = changesUnits(user.role) ? param(asked.change) : "", wanted = changing || param(asked.deal), plate = normalizePlate(param(asked.plate));
  // everything is asked at once; the cars off the sale list follow the sale list's own read
  const unitsRead = inventory.listUnits().catch(() => []);
  const [settings, deals, units, found, others, salespeople] = await Promise.all([getSettings(), listDeals(), unitsRead, wanted ? getDeal(wanted) : Promise.resolve(null),
    unitsRead.then((u) => registerCarsOffTheList(new Set(u.map((x) => x.plate)))).catch(() => []), salespeopleNames()]);
  const live: LiveDeal[] = deals.filter((d) => d.status === "open" && d.balance > 0).map((d) => ({
    id: d.id, dealNo: d.dealNo, buyerName: d.buyerName, plateNos: d.units.map((u) => u.plate_no), receiptCount: d.approvedCount + d.pendingCount,
    committed: d.openingPaid + d.approvedPaid + d.pendingPaid, balance: d.balance,
  }));
  // Change unit, from the deal's page: a new AR for another car, with the same buyer and what they already paid
  const paid = changing && found?.status === "open" ? (await receiptsOfDeal(found.id)).filter((r) => r.status === "approved") : [];
  const change: ChangeDeal | null = changing && found?.status === "open" ? {
    id: found.id, dealNo: found.dealNo, buyerName: found.buyerName, contact: found.buyerContact ?? "", address: found.buyerAddress ?? "", paid: found.openingPaid + found.approvedPaid, opening: found.openingPaid, ...paymentsAgain(paid),
    from: found.units.map((u) => `${u.make_type} (${u.plate})`).join(", "), terms: found.terms,
  } : null;
  const cont: ContinueDeal | null = !changing && found && found.status === "open" ? {
    id: found.id, dealNo: found.dealNo, buyerName: found.buyerName, receiptCount: found.approvedCount + found.pendingCount,
    committed: found.openingPaid + found.approvedPaid + found.pendingPaid, terms: found.terms,
  } : null;
  const invUnits: InvUnit[] = [
    ...units.map((u) => ({ plate: u.plate, makeType: withYear(u.year, u.makeType), color: u.color, status: u.status })),
    ...others.map((u) => ({ plate: u.plate, makeType: withYear(u.year, u.makeType), color: u.color || undefined, status: u.status })), // the cars of Car documents that are not on the sale list
  ];
  const car = cont || change || !plate ? undefined : invUnits.find((u) => normalizePlate(u.plate) === plate && u.status === "Available"); // Sell this car, from Car Inventory
  const receiptNo = await upcomingReceiptNo(settings.print.firstReceiptNo).catch(() => "");
  return <ReceiptForm key={cont?.id ?? change?.id ?? car?.plate ?? "new"} receiptNo={receiptNo} today={manilaToday()} settings={settings} inventory={invUnits} liveDeals={live} continueDeal={cont} changeDeal={change} firstCar={car} seesSale={seesSales(user.role) && user.modules.includes("register")} picksSeller={!isSalesRole(user.role)} salespeople={salespeople} voice={featureOn("VOICE_RECEIPT")} />;
}
