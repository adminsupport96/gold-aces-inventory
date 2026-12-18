import { UserRound } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Car } from "@/lib/docs/car";
import { loadSeller } from "@/lib/docs/seller-server";
import { askedKeys } from "@/lib/docs/seller";
import { sellerLinkBase, sellerToken } from "@/lib/docs/seller-link";
import { idLine } from "@/lib/deed/seller-sheet";
import type { DeedInput } from "@/lib/deed/layout";
import { DeedForm } from "./deed-form";
import { SellerForm } from "./seller-form";

/** The seller's open deed leaves the buyer, the price and the place blank (the owner, 16 Dec 2026). */
const OPEN: (keyof DeedInput)[] = ["vendee_name", "vendee_address", "vendee_cei", "price", "place"];

/** The seller: the registered owner on the CR, their ID, and how to reach the person Buying deals with. Feeds the seller's sheet and the open deed. */
export async function SellerCard({ car, readOnly }: { car: Car; readOnly: boolean }) {
  const view = await loadSeller(car);
  const secret = process.env.GROKBOT_CALLBACK_SECRET?.trim() ?? "";
  // the seller's link (18 Dec 2026): a plain page at a neutral address asking only the boxes still empty
  const link = !view.hasRecord ? { url: null, why: "The car is not in Car Inventory yet." }
    : !askedKeys(view.start).length ? { url: null, why: "Every box is filled: nothing to ask the seller." }
    : !secret ? { url: null, why: "The seller's link is not set up (GROKBOT_CALLBACK_SECRET)." }
    : { url: `${sellerLinkBase()}/f/${sellerToken(car.folder.plate_no, secret)}`, why: null };
  const deed: DeedInput = {
    place: "", vendor_name: view.saved.name, vendor_address: view.saved.address, vendor_cei: idLine(view.saved),
    vendee_name: "", vendee_address: "", vendee_cei: "", price: "", ...view.car,
  };
  return (
    <>
    <Card id="seller">
      <CardHeader><CardTitle className="flex items-center gap-2"><UserRound className="size-5" aria-hidden /> Seller</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">Filled from the checked CR and the owner&apos;s ID. Check each box against the papers, then save: these go on the open deed and on the seller&apos;s sheet.</p>
        {!view.hasRecord && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">This car is not in Car Inventory yet, so nothing can be saved here.</p>}
        {view.warnings.length > 0 && <ul className="list-disc space-y-0.5 rounded-lg bg-amber-50 p-3 pl-7 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">{view.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
        <SellerForm key={JSON.stringify(view.saved)} plate={car.folder.plate_no} saved={view.saved} start={view.start} car={view.car} readOnly={readOnly || !view.hasRecord} link={readOnly ? null : link} answers={view.answers} answeredAt={view.answeredAt} />
      </CardContent>
    </Card>
    <Card id="open-deed" className="gap-0 py-0">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-3 p-4 font-heading text-base font-medium">Open deed of sale <span className="text-sm font-normal text-muted-foreground">(the seller signs; the buyer, price and place stay blank)</span>
          <span className="ml-auto text-xs font-normal text-muted-foreground group-open:hidden">Show</span></summary>
        <CardContent className="space-y-4 pb-4">
          <p className="text-sm text-muted-foreground">Filled from the saved seller&apos;s details and the car&apos;s checked CR. Change the seller&apos;s details above and save to change them here. Nothing here is saved: the deed is the paper.</p>
          <DeedForm key={JSON.stringify(deed)} plate={car.folder.plate_no} initial={deed} open={OPEN} vendorLegend="Seller (vendor): the registered owner on the CR" resetLabel="Start again from the seller's details" />
        </CardContent>
      </details>
    </Card>
    </>
  );
}
