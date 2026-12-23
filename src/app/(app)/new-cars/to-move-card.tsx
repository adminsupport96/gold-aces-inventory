import { ArrowRightLeft } from "lucide-react";
import { Pill } from "@/components/shared/status-badge";
import { CarName } from "@/components/shared/car-name";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatPlate } from "@/lib/cars/standards";
import { formatDate } from "@/lib/dates";
import { docsCheckBadge } from "@/lib/pricelist/handover-text";
import { loadToMove } from "@/lib/pricelist/to-move";
import { CardIcon } from "../documents/[plate]/card-icon";


/** The units on a NEW UNITS tab that are not on PRICELIST yet: checked by the docs officer or not, they wait to be moved there. */
export async function ToMoveCard() {
  const units = await loadToMove().catch(() => null);
  if (!units) return null;
  return (
    <Card id="to-move">
      <CardHeader><CardTitle className="flex items-center gap-3"><CardIcon tint="bg-blue-600"><ArrowRightLeft /></CardIcon> To move to PRICELIST {units.length > 0 && <Pill tone="amber">{units.length}</Pill>}</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-muted-foreground">New units not on PRICELIST yet. Copy each row there, VALIDATED or not, and it leaves this list.</p>
        {units.length === 0 ? <p>Every new unit is on PRICELIST.</p> : (
          <ul className="divide-y rounded-lg ring-1 ring-foreground/10">
            {units.map((u) => (
              <li key={u.plate} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3">
                <CarName className="flex-1 basis-60" body={u.details.body_type ?? ""} name={[u.details.year_model, u.name, u.color].filter(Boolean).join(" ")} plate={formatPlate(u.plate)} />
                <span className="text-muted-foreground">{u.arrived ? `Arrived ${formatDate(u.arrived)}` : "No arrival date"} · {u.tab} row {u.row}</span>
                {(() => { const b = docsCheckBadge(u.docsCheck); return <Pill tone={b.tone}>Docs: {b.label.toLowerCase()}</Pill>; })()}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
