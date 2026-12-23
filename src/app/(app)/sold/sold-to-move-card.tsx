import { Tags } from "lucide-react";
import { CarName } from "@/components/shared/car-name";
import { Pill } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatPlate } from "@/lib/cars/standards";
import { formatManilaDateTime } from "@/lib/dates";
import { loadSoldToMove } from "@/lib/sold/to-move-server";
import { CardIcon } from "../documents/[plate]/card-icon";
import { WithdrawSoldReport } from "./sold-report-buttons";

/** The Sales Manager's list: sold cars to take off PRICELIST and put on the sold units sheet. The sheets take a car off the list by themselves. */
export async function SoldToMoveCard() {
  const rows = await loadSoldToMove().catch((e: unknown) => (e instanceof Error ? e.message : "The list could not be read."));
  return (
    <Card id="sold-to-move">
      <CardHeader><CardTitle className="flex items-center gap-3"><CardIcon tint="bg-orange-600"><Tags /></CardIcon> Sold units to move {Array.isArray(rows) && rows.length > 0 && <Pill tone="amber">{rows.length}</Pill>}</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-muted-foreground">Sold cars still on PRICELIST. Move each one to the sold units sheet, and it leaves this list.</p>
        {typeof rows === "string" ? <p role="alert" className="text-destructive">{rows}</p> : rows.length === 0 ? <p>Nothing to move.</p> : (
          <ul className="divide-y rounded-lg ring-1 ring-foreground/10">
            {rows.map((r) => (
              <li key={r.plate} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3">
                <CarName className="flex-1 basis-60" body={r.body} name={r.car} plate={formatPlate(r.plate)} href={`/documents/${r.plate}`} />
                <span className="text-xs text-muted-foreground">{r.reportedBy ? `Told by ${r.reportedBy}, ${formatManilaDateTime(r.reportedAt!)}` : "Sold, nobody told yet"}</span>
                <Pill tone={r.onPricelist ? "amber" : "emerald"}>{r.onPricelist ? "Still on PRICELIST" : "Off PRICELIST"}</Pill>
                <Pill tone={r.onSoldSheet ? "emerald" : "amber"}>{r.onSoldSheet ? "On the sold sheet" : "Not on the sold sheet"}</Pill>
                {r.reportId && <WithdrawSoldReport id={r.reportId} plate={r.plate} />}
                {r.note && <p className="basis-full text-muted-foreground sm:pl-14">Note: {r.note}</p>}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
