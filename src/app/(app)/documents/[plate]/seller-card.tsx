import { UserRound } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Car } from "@/lib/docs/car";
import { loadSeller } from "@/lib/docs/seller-server";
import { SellerForm } from "./seller-form";

/** The seller: the registered owner on the CR, their ID, and how to reach the person Buying deals with. Feeds the seller's sheet and the open deed. */
export async function SellerCard({ car, readOnly }: { car: Car; readOnly: boolean }) {
  const view = await loadSeller(car);
  return (
    <Card id="seller">
      <CardHeader><CardTitle className="flex items-center gap-2"><UserRound className="size-5" aria-hidden /> Seller</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">Filled from the checked CR and the owner&apos;s ID. Check each box against the papers, then save: these go on the open deed and on the seller&apos;s sheet.</p>
        {!view.hasRecord && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">This car is not in Car Inventory yet, so nothing can be saved here.</p>}
        {view.warnings.length > 0 && <ul className="list-disc space-y-0.5 rounded-lg bg-amber-50 p-3 pl-7 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">{view.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
        <SellerForm plate={car.folder.plate_no} initial={view.seller} car={view.car} readOnly={readOnly || !view.hasRecord} />
      </CardContent>
    </Card>
  );
}
