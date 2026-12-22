import { UserRound } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Car } from "@/lib/docs/car";
import { loadSeller } from "@/lib/docs/seller-server";
import { sellerLinkFor } from "@/lib/docs/seller-link";
import { SellerForm } from "./seller-form";

/** The seller: the registered owner on the CR, their ID, and how to reach the person Buying deals with. Feeds the seller's sheet and the deed to the buyer. */
export async function SellerCard({ car, readOnly }: { car: Car; readOnly: boolean }) {
  const view = await loadSeller(car);
  // the seller's link (18 Dec 2026): a plain page at a neutral address where the seller checks and fills their details
  const link = sellerLinkFor(car.folder.plate_no, view.hasRecord);
  return (
    <Card id="seller">
      <CardHeader><CardTitle className="flex items-center gap-2"><UserRound className="size-5" aria-hidden /> Seller</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">Filled from the checked CR and the owner&apos;s ID. Saved by itself: correct any box and the change is saved when you leave it.</p>
        {!view.hasRecord && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">This car is not in Car Inventory yet, so nothing can be saved here.</p>}
        {view.warnings.length > 0 && <ul className="list-disc space-y-0.5 rounded-lg bg-amber-50 p-3 pl-7 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">{view.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
        <SellerForm plate={car.folder.plate_no} saved={view.saved} start={view.start} car={view.car} readOnly={readOnly || !view.hasRecord} link={readOnly ? null : link} answers={view.answers} answeredAt={view.answeredAt} who={view.who} />
      </CardContent>
    </Card>
  );
}
