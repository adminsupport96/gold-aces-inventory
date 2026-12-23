import { Suspense } from "react";
import Link from "next/link";
import { CarFront } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { Button } from "@/components/ui/button";
import { requireModule } from "@/lib/auth";
import { loadBodies } from "@/lib/cars/bodies";
import { loadAwaitingPrice } from "@/lib/cars/read";
import { priceListSheetOn } from "@/lib/pricelist/sheet";
import { loadDocsSummaries } from "@/lib/docs/summary";
import { PriceBoard } from "./price-board";
import { ToMoveCard } from "./to-move-card";

export default function NewCarsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Prices" description={priceListSheetOn() ? "Set a price. It is saved to the car's PRICELIST row." : "Set a price, and the car goes into Car Inventory."} />
      <Suspense fallback={<PageSkeleton />}><Content /></Suspense>
    </div>
  );
}

async function Content() {
  await requireModule("pricing");
  const [cars, docs, bodies] = await Promise.all([loadAwaitingPrice(), loadDocsSummaries().catch(() => new Map()), loadBodies()]);
  const toMove = <Suspense fallback={null}><ToMoveCard /></Suspense>;
  if (!cars.length) return <div className="space-y-6">{toMove}<EmptyState icon={CarFront} title="Nothing is waiting for a price" description={priceListSheetOn() ? "Every car on PRICELIST has a price." : "Every car in stock has a price."} action={<Button variant="outline" nativeButton={false} render={<Link href="/cars" />}>Open Car Inventory</Button>} /></div>;
  // where each car's papers stand, so a car is not priced blind (one whose papers are still in review says so)
  const papers = Object.fromEntries(cars.map((c) => { const d = docs.get(c.plate); return [c.plate, d ? { label: d.label, tone: d.tone } : { label: "No documents folder yet", tone: "zinc" as const }]; }));
  return <div className="space-y-6">{toMove}<PriceBoard cars={cars} papers={papers} bodies={Object.fromEntries(cars.map((c) => [c.plate, bodies.get(c.plate) ?? ""]))} /></div>;
}
