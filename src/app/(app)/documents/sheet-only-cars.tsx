import Link from "next/link";
import { Sheet, TriangleAlert } from "lucide-react";
import { SheetProblems } from "./sheet-problems";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { newUnitsNotInApp } from "@/lib/pricelist/send";

const day = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "—");

/** The cars the staff typed on the price list sheet's new units tab that are not in the app yet (sold ones left out), so the docs officer sees them. */
export async function SheetOnlyCars({ canAct }: { canAct: boolean }) {
  const got = await newUnitsNotInApp().catch((e: unknown) => ({ error: e instanceof Error ? e.message : "unknown" }));
  if (!got) return null;
  if ("error" in got) return <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">The new units tab of the price list sheet could not be read ({got.error}).</p>;
  if (!got.units.length && !got.toFix.length) return null;
  return (
    <>
    {got.toFix.length > 0 && (
      <div id="sheet-format" role="alert" className="space-y-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
        <p className="flex items-center gap-2 font-medium"><TriangleAlert className="size-4" aria-hidden /> {got.toFix.length === 1 ? "A car" : `${got.toFix.length} cars`} on {got.tab} with cells not in the sheet&apos;s format</p>
        <p>The app does not take these values until they are fixed on the sheet. Sold cars are left out.</p>
        {got.toFix.map((u) => <SheetProblems key={`${u.plate}-${u.row}`} plate={u.plate} problems={u.problems} />)}
      </div>
    )}
    {got.units.length > 0 && <Card id="sheet-only">
      <details>
        <summary className="cursor-pointer list-none">
          <CardHeader><CardTitle className="flex flex-wrap items-center gap-2"><Sheet className="size-5" aria-hidden /> On {got.tab}, not in the app yet ({got.units.length})<span className="ml-auto text-xs font-normal text-muted-foreground">Show</span></CardTitle></CardHeader>
        </summary>
        <CardContent className="space-y-3 text-sm">
          <p className="text-muted-foreground">Cars typed on the price list sheet that nobody has added here, so they have no folder and no checklist yet. Cars the sold units sheet says are SOLD are left out. Adding one starts Add a car with the sheet&apos;s details: check them against the OR/CR.</p>
          <ul className="divide-y rounded-lg ring-1 ring-foreground/10">
            {got.units.map((u) => (
              <li key={`${u.plate}-${u.row}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-3">
                <span className="w-24 font-mono font-medium">{u.plate}</span>
                <span className="min-w-48 flex-1">{[u.details.year_model, u.name].filter(Boolean).join(" ")} <span className="text-muted-foreground">{u.color}</span></span>
                <span className="text-muted-foreground">Arrived {day(u.arrived)} · row {u.row}</span>
                {u.onPriceList && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200">On PRICELIST</span>}
                {u.reserved && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Reserved</span>}
                {canAct && <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/documents/add?plate=${u.plate}`} />}>Add to the app</Button>}
              </li>
            ))}
          </ul>
        </CardContent>
      </details>
    </Card>}
    </>
  );
}
