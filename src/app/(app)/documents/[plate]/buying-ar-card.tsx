import { Card, CardContent } from "@/components/ui/card";
import type { Car } from "@/lib/docs/car";
import { loadSeller } from "@/lib/docs/seller-server";
import { withAnswers } from "@/lib/docs/seller";
import { manilaToday } from "@/lib/dates";
import { docsDb } from "@/lib/docsbible/review-server";
import { breakdownStart, type ArInput } from "@/lib/deed/buying-ar";
import { BuyingArForm } from "./buying-ar-form";

/** The AR the seller signs when Gold Aces pays them: the seller from the Seller card, the amount from the buying price, the car from the checked CR. */
export async function BuyingArCard({ car }: { car: Car }) {
  const plate = car.folder.plate_no;
  const [view, { data }] = await Promise.all([loadSeller(car), docsDb().from("docs_units_current").select("buying_price").eq("plate_no", plate).maybeSingle()]);
  const price = Number((data as { buying_price?: number | string | null } | null)?.buying_price) || null;
  const initial: ArInput = {
    received_by: withAnswers(view.start, view.answers).name, amount: price ? price.toLocaleString("en-US") : "", method: "Cash", from: "", paying_for: "full payment",
    ...view.car, date: manilaToday(), place: "Mandaue City, Cebu", breakdown: breakdownStart(price), total: "",
  };
  return (
    <Card id="buying-ar" className="gap-0 py-0">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-3 p-4 font-heading text-base font-medium">Acknowledgment receipt <span className="text-sm font-normal text-muted-foreground">(the seller signs when paid)</span>
          <span className="ml-auto text-xs font-normal text-muted-foreground group-open:hidden">Show</span></summary>
        <CardContent className="pb-4"><BuyingArForm key={JSON.stringify(initial)} plate={plate} initial={initial} /></CardContent>
      </details>
    </Card>
  );
}
