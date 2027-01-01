import { after } from "next/server";
import { Sheet } from "lucide-react";
import { Pill } from "@/components/shared/status-badge";
import { CardContent } from "@/components/ui/card";
import type { Car } from "@/lib/docs/car";
import { sendWhenReady, sheetState } from "@/lib/pricelist/send";
import { addingCars } from "@/lib/roles";
import { SheetProblems } from "../sheet-problems";
import { FoldCard } from "./fold-card";

/** The car and the price list sheet's new units tab: on it (which row), or what it waits for before it goes there by itself. */
export async function SheetCard({ car }: { car: Car; canAct?: boolean }) {
  const s = await sheetState(car).catch((e: unknown) => ({ error: e instanceof Error ? e.message : "unknown" }));
  if (!s) return null;
  // ready but not there (the automatic add failed, say the sheet was busy): it is tried again whenever the page is opened
  if (!("error" in s) && s.row === null && !s.blocker && s.preview) after(() => sendWhenReady(car.folder.plate_no).catch((e) => console.error("new units row:", e instanceof Error ? e.message : e)));
  const look = !("error" in s) && s.row !== null && s.problems.length + s.differences.length > 0;
  return (
    <FoldCard id="sheet" icon={<Sheet />} tint="bg-green-700" title="Price list sheet" open={look} end={<Pill tone={look ? "amber" : "zinc"}>{"error" in s ? "Can't read it" : look ? "To fix" : s.row !== null ? `Row ${s.row}` : "Not on it yet"}</Pill>}>
      <CardContent className="space-y-3 text-sm">
        {"error" in s ? <p className="text-muted-foreground">Could not read the sheet ({s.error}). Reload to try again.</p>
          : s.row !== null ? <>
              <p>On {s.tab}, row {s.row}. Sheet details (arrival date, mileage, owner order, spare key and others) are changed on the sheet. This page follows within a minute.</p>
              {s.problems.length > 0 && <div role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                <p className="font-medium">Some cells are not in the sheet&apos;s format. Fix them on the sheet first.</p>
                <SheetProblems problems={s.problems} />
              </div>}
              {s.differences.length > 0 && <div className="rounded-lg bg-amber-50 p-3 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                <p className="font-medium">The sheet and the papers don&apos;t match. The deed uses the car record; if the sheet is wrong, fix it there.</p>
                <ul className="mt-1 list-disc pl-5">{s.differences.map(([label, app, sheet]) => <li key={label}>{label}: car record {app}, sheet {sheet}</li>)}</ul>
              </div>}
            </>
          : <>
              <p className="text-muted-foreground">{s.blocker ? `Not on ${s.tab} yet.${addingCars() ? " It goes there once its OR and CR are checked." : ""}` : `Being added to ${s.tab}. Reload in a moment.`}</p>
              {s.blocker && <p className="rounded-lg bg-amber-50 p-3 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">{s.blocker}</p>}
            </>}
      </CardContent>
    </FoldCard>
  );
}
