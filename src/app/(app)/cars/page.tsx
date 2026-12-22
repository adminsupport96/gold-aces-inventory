import { Suspense } from "react";
import Link from "next/link";
import { Download, TriangleAlert } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { Button } from "@/components/ui/button";
import { requireModule } from "@/lib/auth";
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
    <div className="wide-page mac max-lg:space-y-6">
      <div className="lg:hidden"><PageHeader title="Car Inventory" description={priceListSheetOn() ? "Cars in stock and sold. Change prices in the sheet, then reload." : "Cars in stock and sold. Open a car for its details."} /></div>
      <Suspense fallback={<div className="lg:p-6"><PageSkeleton /></div>}><Content /></Suspense>
    </div>
  );
}

/** Something waiting for a person: a box on a phone, a small pill on a computer. */
const NOTICE = "flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950 lg:rounded-full lg:py-1 lg:pr-1 lg:pl-3.5 dark:bg-amber-500/10 dark:text-amber-100";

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
      <div role="alert" className="flex gap-3 rounded-xl bg-amber-50 p-4 text-sm lg:m-6 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p>{loaded.e instanceof Error ? loaded.e.message : "Car Inventory could not be read."} Try again in a moment.</p>
      </div>
    );
  }
  const data: CarsData = loaded.d;
  const docs = Object.fromEntries(docsMap);
  return (
    <CarsBoard cars={data.cars.map((c) => forRole(c, user.role))} role={user.role} docs={docs} canEdit={canOpenSheet} canEditRemarks={editsCars(user.role) && sheet} canEditDetails={isAdmin(user.role) && !sheet} canOpenDocs={user.modules.includes("register")} canSell={user.modules.includes("new")}>
      {waiting > 0 && (
        <div className={NOTICE}>
          <p className="min-w-0 flex-1">{waiting} new {waiting === 1 ? "car is" : "cars are"} waiting for a price.</p>
          <Button size="sm" variant="outline" nativeButton={false} render={<Link href="/new-cars" />}>Set the prices</Button>
        </div>
      )}
      {tidyCount > 0 && (
        <div className={NOTICE}>
          <p className="min-w-0 flex-1">{tidyCount} car {tidyCount === 1 ? "detail is" : "details are"} not in the standard format.</p>
          <Button size="sm" variant="outline" nativeButton={false} render={<Link href="/cars/tidy" />}>Tidy up</Button>
        </div>
      )}
      {openChecks > 0 && (
        <div className={NOTICE}>
          <p className="min-w-0 flex-1">{openChecks} {openChecks === 1 ? "thing" : "things"} to check: Car Inventory and Car documents don&apos;t match, or a value could not be read.</p>
          <Button size="sm" variant="outline" nativeButton={false} render={<Link href="/data-check?tab=differences" />}>Open the data check</Button>
        </div>
      )}
      {inApp > 0 && (
        <div className="flex justify-end">
          <Button variant="outline" size="sm" nativeButton={false} render={<a href="/api/cars/export" download />}><Download /> Download Excel</Button>
        </div>
      )}
    </CarsBoard>
  );
}
