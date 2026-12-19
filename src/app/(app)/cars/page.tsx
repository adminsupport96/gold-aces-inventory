import { Suspense } from "react";
import Link from "next/link";
import { Download, TriangleAlert } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { Button } from "@/components/ui/button";
import { requireModule } from "@/lib/auth";
import { pageNote } from "@/lib/page-notes";
import { editsCars, editsPapers, isAdmin } from "@/lib/roles";
import { docsDb } from "@/lib/docsbible/review-server";
import { countOpenSyncItems } from "@/lib/pricelist/sync-server";
import { forRole } from "@/lib/cars/model";
import { countAwaitingPrice, loadCars, type CarsData } from "@/lib/cars/read";
import { loadTidy } from "@/lib/cars/tidy-server";
import { loadDocsSummaries } from "@/lib/docs/summary";
import { priceListSheetOn } from "@/lib/pricelist/sheet";
import { CarsBoard } from "./cars-board";

export default function CarsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Car Inventory" description={`Every car in stock, and every car that was sold (search its plate or open the Sold tile): can it be sold, is it being repaired, how long has it been here, what price was agreed. ${priceListSheetOn() ? "The cars in stock come from the price list sheet (read only)." : "This is the app’s own list."}`} />
      <Suspense fallback={<PageSkeleton />}><Content /></Suspense>
    </div>
  );
}

async function Content() {
  const user = await requireModule("cars");
  const sheet = priceListSheetOn(); // the list is the price list sheet's, read only: nobody edits it here
  const canOpenSheet = editsCars(user.role) && !sheet; // the roles that edit the price list
  const canCheck = editsPapers(user.role) || editsCars(user.role);
  // everything the page needs is asked at the same time (it used to be one after the other)
  const [loaded, docsMap, inApp, openChecks, tidyCount, waiting] = await Promise.all([
    loadCars().then((d) => ({ ok: true as const, d }), (e: unknown) => ({ ok: false as const, e })),
    loadDocsSummaries().catch(() => new Map()),
    // the Excel copy in the price list's layout, once the price list is in the database (for the roles that edit it)
    canOpenSheet ? docsDb().from("docs_units").select("id", { count: "exact", head: true }).eq("in_stock", true).then((r) => (r.error ? 0 : r.count ?? 0), () => 0) : 0,
    canCheck ? countOpenSyncItems() : 0,
    isAdmin(user.role) ? loadTidy().then((t) => t.length, () => 0) : 0, // details written in different ways, for the Admins to tidy
    user.modules.includes("pricing") && !sheet ? countAwaitingPrice() : 0, // new cars with no price yet are not in this list
  ]);
  if (!loaded.ok) {
    return (
      <div role="alert" className="flex gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p>{loaded.e instanceof Error ? loaded.e.message : "Car Inventory could not be read."} Try again in a moment.</p>
      </div>
    );
  }
  const data: CarsData = loaded.d;
  const docs = Object.fromEntries(docsMap);
  return (
    <>
      <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">{sheet ? "The cars in stock, read from the PRICELIST tab of the price list sheet. Read only: change a price or status in the sheet, then reload this page." : pageNote("cars", user.role)}</p>
      {waiting > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
          <p className="min-w-0 flex-1">{waiting} new {waiting === 1 ? "car is" : "cars are"} waiting for a price. {waiting === 1 ? "It goes" : "They go"} into this list once priced.</p>
          <Button size="sm" variant="outline" nativeButton={false} render={<Link href="/new-cars" />}>Set the prices</Button>
        </div>
      )}
      {tidyCount > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
          <p className="min-w-0 flex-1">{tidyCount} car {tidyCount === 1 ? "detail is" : "details are"} not written the standard way (mileage, fuel, color...). Tidy them so every car reads the same.</p>
          <Button size="sm" variant="outline" nativeButton={false} render={<Link href="/cars/tidy" />}>Tidy up</Button>
        </div>
      )}
      {openChecks > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
          <p className="min-w-0 flex-1">{openChecks} {openChecks === 1 ? "thing" : "things"} to check: Car Inventory and Car documents do not say the same thing, or a value could not be read.</p>
          <Button size="sm" variant="outline" nativeButton={false} render={<Link href="/data-check?tab=differences" />}>Open the data check</Button>
        </div>
      )}
      {inApp > 0 && (
        <div className="flex justify-end">
          <Button variant="outline" size="sm" nativeButton={false} render={<a href="/api/cars/export" download />}><Download /> Download Excel</Button>
        </div>
      )}
      <CarsBoard cars={data.cars.map((c) => forRole(c, user.role))} role={user.role} docs={docs} canEdit={canOpenSheet} canEditRemarks={editsCars(user.role) && sheet} canEditDetails={isAdmin(user.role) && !sheet} canOpenDocs={user.modules.includes("register")} fromSheet={sheet} />
    </>
  );
}
