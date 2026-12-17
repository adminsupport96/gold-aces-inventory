import Link from "next/link";
import { Tags } from "lucide-react";
import { Pill } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatPlate } from "@/lib/cars/standards";
import { formatManilaDateTime } from "@/lib/dates";
import { loadSoldToMove } from "@/lib/sold/to-move-server";
import { WithdrawSoldReport } from "./sold-report-buttons";

/** The Sales Manager's list: sold cars to take off PRICELIST and put on the sold units sheet. The sheets take a car off the list by themselves. */
export async function SoldToMoveCard() {
  const rows = await loadSoldToMove().catch((e: unknown) => (e instanceof Error ? e.message : "The list could not be read."));
  return (
    <Card id="sold-to-move">
      <CardHeader><CardTitle className="flex items-center gap-2"><Tags className="size-5" aria-hidden /> Sold units to move {Array.isArray(rows) && rows.length > 0 && <Pill tone="amber">{rows.length}</Pill>}</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-muted-foreground">Cars someone said are sold, and cars sold on the sold units sheet or in the app that are still on PRICELIST. Take each off PRICELIST and put it on the sold units sheet: it leaves this list by itself once it is off PRICELIST and SOLD on the sold units sheet.</p>
        {typeof rows === "string" ? <p role="alert" className="text-destructive">{rows}</p> : rows.length === 0 ? <p>Nothing to move.</p> : (
          <ul className="divide-y rounded-lg border">
            {rows.map((r) => (
              <li key={r.plate} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3">
                <Link href={`/documents/${r.plate}`} className="font-mono font-medium underline-offset-2 hover:underline">{formatPlate(r.plate)}</Link>
                <span className="min-w-0 flex-1">{r.car}</span>
                <span className="text-muted-foreground">{r.reportedBy ? `Told by ${r.reportedBy}, ${formatManilaDateTime(r.reportedAt!)}` : "Sold, nobody told yet"}</span>
                <Pill tone={r.onPricelist ? "amber" : "emerald"}>{r.onPricelist ? "Still on PRICELIST" : "Off PRICELIST"}</Pill>
                <Pill tone={r.onSoldSheet ? "emerald" : "amber"}>{r.onSoldSheet ? "On the sold sheet" : "Not on the sold sheet"}</Pill>
                {r.reportId && <WithdrawSoldReport id={r.reportId} plate={r.plate} />}
                {r.note && <p className="basis-full text-muted-foreground">Note: {r.note}</p>}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
