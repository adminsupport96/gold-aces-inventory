import { ArrowRightLeft } from "lucide-react";
import { Pill } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatPlate } from "@/lib/cars/standards";
import { formatDate } from "@/lib/dates";
import { loadToMove } from "@/lib/pricelist/to-move";

const CHECK_TONE: Record<string, "emerald" | "amber" | "red"> = { CHECKED: "emerald", "FOR CHECKING": "amber", "TO FIX": "red" };

/** The units on a NEW UNITS tab that are not on PRICELIST yet: checked by the docs officer or not, they wait to be moved there. */
export async function ToMoveCard() {
  const units = await loadToMove().catch(() => null);
  if (!units) return null;
  return (
    <Card id="to-move">
      <CardHeader><CardTitle className="flex items-center gap-2"><ArrowRightLeft className="size-5" aria-hidden /> To move to PRICELIST {units.length > 0 && <Pill tone="amber">{units.length}</Pill>}</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-muted-foreground">Units on a NEW UNITS tab that are not on PRICELIST yet (sold ones on the sold units sheet are left out). Copy each row into PRICELIST; it leaves this list by itself once its plate is there. DOCS CHECK is the docs officer&apos;s column P: a unit may be moved before she has checked it.</p>
        {units.length === 0 ? <p>Every new unit is on PRICELIST.</p> : (
          <ul className="divide-y rounded-lg border">
            {units.map((u) => (
              <li key={u.plate} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3">
                <span className="font-mono font-medium">{formatPlate(u.plate)}</span>
                <span className="min-w-0 flex-1">{[u.details.year_model, u.name, u.color].filter(Boolean).join(" ")}</span>
                <span className="text-muted-foreground">{u.arrived ? `Arrived ${formatDate(u.arrived)}` : "No arrival date"} · {u.tab} row {u.row}</span>
                {u.reserved && <Pill tone="purple">Reserved</Pill>}
                <Pill tone={CHECK_TONE[u.docsCheck] ?? "zinc"}>{u.docsCheck ? `Docs: ${u.docsCheck.toLowerCase()}` : "Docs: —"}</Pill>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
