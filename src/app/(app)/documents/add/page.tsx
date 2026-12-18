import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireModuleFor } from "@/lib/auth";
import { loadSuggestions } from "@/lib/docsbible/add-unit-server";
import { featureOn } from "@/lib/features";
import { addsCars, seesBuyingPrice } from "@/lib/roles";
import { newUnitOnSheet } from "@/lib/pricelist/send";
import { AddFlow } from "./add-flow";

export default function AddDocumentsPage({ searchParams }: PageProps<"/documents/add">) {
  return (
    <div className="space-y-6">
      <PageHeader title="Add a car" description="Add the photos of the CR and OR to fill in the car's details (or type them), check them, then add the photos of its other papers. The car is added to Gold Aces, the photos go into its folder in Available units (made for you if it does not exist), and each one is read as it arrives." />
      <Suspense fallback={<PageSkeleton />}><Content searchParams={searchParams} /></Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/documents/add">["searchParams"] }) {
  const user = await requireModuleFor("documents", addsCars); // the Buying team and the Admins
  const q = await searchParams;
  const initialPlate = typeof q.plate === "string" ? q.plate.toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, 12) : "";
  // opened from a car of the new units tab: the form starts from its row (the person checks it against the OR/CR)
  const fromSheet = initialPlate ? await newUnitOnSheet(initialPlate).catch(() => null) : null;
  return <AddFlow initialPlate={initialPlate} fromSheet={fromSheet ? { row: fromSheet.row, details: fromSheet.details, remarks: fromSheet.remarks } : null} buyingPrices={seesBuyingPrice(user.role)} repairsOn={featureOn("REPAIRS")} suggestions={await loadSuggestions().catch(() => ({ makes: [], colors: [], models: [] }))} />;
}
