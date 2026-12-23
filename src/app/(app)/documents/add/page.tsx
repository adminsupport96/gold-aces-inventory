import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireModuleFor } from "@/lib/auth";
import { loadSuggestions } from "@/lib/docsbible/add-unit-server";
import { addsCars, seesBuyingPrice } from "@/lib/roles";
import { getDeal } from "@/lib/data";
import { tradeInDetails } from "@/lib/deal/trade-in";
import { newUnitOnSheet } from "@/lib/pricelist/send";
import { AddFlow } from "./add-flow";

export default function AddDocumentsPage({ searchParams }: PageProps<"/documents/add">) {
  return (
    <div className="space-y-6">
      <PageHeader title="Add a car" description="Four short steps. The car is saved at step 3." />
      <Suspense fallback={<PageSkeleton />}><Content searchParams={searchParams} /></Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/documents/add">["searchParams"] }) {
  const user = await requireModuleFor("documents", addsCars); // the Buying team and the Admins
  const q = await searchParams;
  const traded = typeof q.tradein === "string" ? await getDeal(q.tradein) : null, ti = traded?.terms.hasTi ? traded.terms.ti : null; // a buyer's trade-in, from the Telegram message
  const asked = ti?.plate || q.plate;
  const initialPlate = typeof asked === "string" ? asked.toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, 12) : "";
  // opened from a car of the new units tab: the form starts from its row (the person checks it against the OR/CR)
  const fromSheet = initialPlate ? await newUnitOnSheet(initialPlate).catch(() => null) : null;
  return <AddFlow initialPlate={initialPlate} fromSheet={fromSheet ? { row: fromSheet.row, details: fromSheet.details, remarks: fromSheet.remarks, arrived: fromSheet.arrived } : null} tradeIn={ti ? { from: traded!.buyerName, details: tradeInDetails(ti, seesBuyingPrice(user.role)) } : null} buyingPrices={seesBuyingPrice(user.role)} suggestions={await loadSuggestions().catch(() => ({ makes: [], colors: [], models: [] }))} />;
}
