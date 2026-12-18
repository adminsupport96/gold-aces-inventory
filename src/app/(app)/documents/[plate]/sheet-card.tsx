import { after } from "next/server";
import { Sheet } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Car } from "@/lib/docs/car";
import { sendWhenReady, sheetState } from "@/lib/pricelist/send";
import { SheetProblems } from "../sheet-problems";

/** The car and the price list sheet's new units tab: on it (which row), or what it waits for before it goes there by itself. */
export async function SheetCard({ car }: { car: Car; canAct?: boolean }) {
  const s = await sheetState(car).catch((e: unknown) => ({ error: e instanceof Error ? e.message : "unknown" }));
  if (!s) return null;
  // ready but not there (the automatic add failed, say the sheet was busy): it is tried again whenever the page is opened
  if (!("error" in s) && s.row === null && !s.blocker && s.preview) after(() => sendWhenReady(car.folder.plate_no).catch((e) => console.error("new units row:", e instanceof Error ? e.message : e)));
  return (
    <Card id="sheet">
      <CardHeader><CardTitle className="flex items-center gap-2"><Sheet className="size-5" aria-hidden /> Price list sheet</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        {"error" in s ? <p className="text-muted-foreground">Could not read the sheet ({s.error}). Reload to try again.</p>
          : s.row !== null ? <>
              <p>On {s.tab}, row {s.row}. The sheet is the truth for its arrival date, brand, mileage, transmission, fuel, owner order, LTO office, CS no. and spare key: change those on the sheet, and this page follows within a minute.</p>
              {s.problems.length > 0 && <div role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                <p className="font-medium">Cells of this row are not in the sheet&apos;s format: the app does not take them until they are fixed on the sheet.</p>
                <SheetProblems problems={s.problems} />
              </div>}
              {s.differences.length > 0 && <div className="rounded-lg bg-amber-50 p-3 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                <p className="font-medium">The sheet and the papers say it differently. The deed prints the car record&apos;s value; if the sheet is the one that is wrong, fix it there.</p>
                <ul className="mt-1 list-disc pl-5">{s.differences.map(([label, app, sheet]) => <li key={label}>{label}: car record {app}, sheet {sheet}</li>)}</ul>
              </div>}
            </>
          : <>
              <p className="text-muted-foreground">{s.blocker ? `Not on ${s.tab} yet. It goes there by itself, in light red, once its OR and CR are checked.` : `Being added to ${s.tab}, in light red. Reload in a moment.`}</p>
              {s.blocker && <p className="rounded-lg bg-amber-50 p-3 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">{s.blocker}</p>}
            </>}
      </CardContent>
    </Card>
  );
}
