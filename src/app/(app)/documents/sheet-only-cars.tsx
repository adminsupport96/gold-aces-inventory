import Link from "next/link";
import { Sheet, TriangleAlert } from "lucide-react";
import { SheetProblems } from "./sheet-problems";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { sheetOverview } from "@/lib/pricelist/send";

const day = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "—");

const warn = "space-y-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200";

/** Car documents and the price list sheet (16 Dec 2026): the app makes a car for each one on a NEW UNITS tab by itself, so this only shows what
 *  needs a person: cells out of format, cars in the app that are on no tab, a tab the app cannot read, or too many new cars at once. */
export async function SheetOnlyCars({ canAct }: { canAct: boolean }) {
  const got = await sheetOverview().catch((e: unknown) => ({ error: e instanceof Error ? e.message : "unknown" }));
  if (!got) return null;
  if ("error" in got) return <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">The NEW UNITS tabs of the price list sheet could not be read ({got.error}).</p>;
  const tabs = got.tabs.join(", ") || "the NEW UNITS tab";
  return (
    <>
    {got.badTabs.length > 0 && <p role="alert" className={warn}><TriangleAlert className="mr-1.5 inline size-4" aria-hidden />{got.badTabs.join(", ")}: its columns are not the NEW UNITS layout (Date Arrived in A, PLATE # in I, on the header row), so the app does not read it. Fix its header row.</p>}
    {got.blocked > 0 && <p role="alert" className={warn}><TriangleAlert className="mr-1.5 inline size-4" aria-hidden />{got.blocked} cars on {tabs} are not in the app and not SOLD on the sold units sheet: too many at once, so none was added. Check that the sold units sheet still has its SALES tabs, then add them one by one below, or ask an Admin.</p>}
    {got.toFix.length > 0 && (
      <div id="sheet-format" role="alert" className={warn}>
        <p className="flex items-center gap-2 font-medium"><TriangleAlert className="size-4" aria-hidden /> {got.toFix.length === 1 ? "A car" : `${got.toFix.length} cars`} on {tabs} with cells not in the sheet&apos;s format</p>
        <p>The app does not take these values until they are fixed on the sheet. Sold cars are left out.</p>
        {got.toFix.map((u) => <SheetProblems key={`${u.tab}-${u.plate}-${u.row}`} plate={u.plate} problems={u.problems} />)}
      </div>
    )}
    {got.orphans.length > 0 && (
      <div id="sheet-orphans" role="alert" className={warn}>
        <p className="flex items-center gap-2 font-medium"><TriangleAlert className="size-4" aria-hidden /> {got.orphans.length === 1 ? "A car" : `${got.orphans.length} cars`} in stock here but on no NEW UNITS tab</p>
        <p>Add its row on the sheet, or correct its plate there if it is typed differently. The app never removes a car with papers or a sale by itself.</p>
        <ul className="space-y-1">{got.orphans.map((o) => <li key={o.plate}><Link className="font-mono font-medium underline underline-offset-2" href={`/documents/${o.plate}`}>{o.plate}</Link> {o.car}</li>)}</ul>
      </div>
    )}
    {got.units.length > 0 && <Card id="sheet-only">
      <details>
        <summary className="cursor-pointer list-none">
          <CardHeader><CardTitle className="flex flex-wrap items-center gap-2"><Sheet className="size-5" aria-hidden /> On {tabs}, not in the app yet ({got.units.length})<span className="ml-auto text-xs font-normal text-muted-foreground">Show</span></CardTitle></CardHeader>
        </summary>
        <CardContent className="space-y-3 text-sm">
          <p className="text-muted-foreground">{got.blocked ? "Held back: too many at once (see above)." : "The app adds these by itself within a minute of the sheet changing: no need to add them."} Cars the sold units sheet says are SOLD are left out.</p>
          <ul className="divide-y rounded-lg ring-1 ring-foreground/10">
            {got.units.map((u) => (
              <li key={`${u.tab}-${u.plate}-${u.row}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-3">
                <span className="w-24 font-mono font-medium">{u.plate}</span>
                <span className="min-w-48 flex-1">{[u.details.year_model, u.name].filter(Boolean).join(" ")} <span className="text-muted-foreground">{u.color}</span></span>
                <span className="text-muted-foreground">Arrived {day(u.arrived)} · {u.tab} row {u.row}</span>
                {u.onPriceList && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200">On PRICELIST</span>}
                {u.reserved && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Reserved</span>}
                {canAct && got.blocked > 0 && <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/documents/add?plate=${u.plate}`} />}>Add to the app</Button>}
              </li>
            ))}
          </ul>
        </CardContent>
      </details>
    </Card>}
    </>
  );
}
