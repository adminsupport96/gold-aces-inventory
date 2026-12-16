import { Suspense } from "react";
import Link from "next/link";
import { CarFront } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { Button } from "@/components/ui/button";
import { requireModule } from "@/lib/auth";
import { loadAwaitingPrice } from "@/lib/cars/read";
import { priceListSheetOn } from "@/lib/pricelist/sheet";
import { loadDocsSummaries } from "@/lib/docs/summary";
import { PriceBoard } from "./price-board";
import { ToMoveCard } from "./to-move-card";

export default function NewCarsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="New cars to price" description={priceListSheetOn() ? "A car on the PRICELIST tab with no price (no PRICE and no SALE) waits here. The price you set is written into that car's own PRICELIST row (PRICE, and TARGET if it is empty). A car already priced on the sheet never shows here. Only the Super Admin and the Admins see this page." : "A car that was just added has no price yet. Set its price here: only then does it go into Car Inventory. Only the Super Admin and the Admins see this page."} />
      <Suspense fallback={<PageSkeleton />}><Content /></Suspense>
    </div>
  );
}

async function Content() {
  await requireModule("pricing");
  const [cars, docs] = await Promise.all([loadAwaitingPrice(), loadDocsSummaries().catch(() => new Map())]);
  const toMove = <Suspense fallback={null}><ToMoveCard /></Suspense>;
  if (!cars.length) return <div className="space-y-6">{toMove}<EmptyState icon={CarFront} title="Nothing is waiting for a price" description={priceListSheetOn() ? "Every car on PRICELIST has its price. A car put on PRICELIST without one shows up here." : "Every car in stock has its price. A car added with Add a car shows up here until you price it."} action={<Button variant="outline" nativeButton={false} render={<Link href="/cars" />}>Open Car Inventory</Button>} /></div>;
  // where each car's papers stand, so a car is not priced blind (one whose papers are still in review says so)
  const papers = Object.fromEntries(cars.map((c) => { const d = docs.get(c.plate); return [c.plate, d ? { label: d.label, tone: d.tone } : { label: "No documents folder yet", tone: "zinc" as const }]; }));
  return <div className="space-y-6">{toMove}<PriceBoard cars={cars} papers={papers} /></div>;
}
