import { Sheet } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Car } from "@/lib/docs/car";
import { sheetState } from "@/lib/pricelist/send";
import { NEW_UNIT_HEADINGS } from "@/lib/pricelist/sheet-rows";
import { SaveToSheet } from "./save-to-sheet";

/** The car and the price list sheet's new units tab: on it (which row), or the "Validated. Save to Sheets" button once its OR/CR are settled. */
export async function SheetCard({ car, canAct }: { car: Car; canAct: boolean }) {
  const s = await sheetState(car).catch((e: unknown) => ({ error: e instanceof Error ? e.message : "unknown" }));
  if (!s) return null;
  return (
    <Card id="sheet">
      <CardHeader><CardTitle className="flex items-center gap-2"><Sheet className="size-5" aria-hidden /> Price list sheet</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        {"error" in s ? <p className="text-muted-foreground">Could not read the sheet ({s.error}). Reload to try again.</p>
          : s.row !== null ? <p>On {s.tab}, row {s.row}.</p>
          : <>
              <p className="text-muted-foreground">Not on {s.tab} yet. It goes there only when someone checks its OR and CR against its details and presses the button. Nothing else is written to the sheet.</p>
              {s.blocker && <p className="rounded-lg bg-amber-50 p-3 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">{s.blocker}</p>}
              {canAct && <SaveToSheet plate={car.folder.plate_no} tab={s.tab} headings={NEW_UNIT_HEADINGS} row={s.preview} ready={!s.blocker} />}
            </>}
      </CardContent>
    </Card>
  );
}
