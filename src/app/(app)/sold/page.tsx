import { Suspense } from "react";
import { TriangleAlert } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireModule } from "@/lib/auth";
import { movesSoldUnits } from "@/lib/roles";
import { loadSoldRows, soldSheetOn } from "@/lib/sold/sheet";
import { SoldToMoveCard } from "./sold-to-move-card";
import { SoldBoard } from "./sold-board";

export default function SoldUnitsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Sold units" description="Every reservation and sale of the sold units sheet, month by month, read only. Change them in the sheet, then reload this page." />
      <Suspense fallback={<PageSkeleton />}><Content /></Suspense>
    </div>
  );
}

async function Content() {
  const user = await requireModule("soldinfo"); // who sees it: the role's default, changed per person on the Users page
  const toMove = movesSoldUnits(user.role) ? <SoldToMoveCard /> : null; // the Sales Manager's job: sold cars off PRICELIST and onto the sold units sheet
  if (!soldSheetOn()) return <div className="space-y-6">{toMove}<p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">The sold units sheet is not set up (SOLD_SHEET_ID).</p></div>;
  const loaded = await loadSoldRows().then((rows) => ({ ok: true as const, rows }), (e: unknown) => ({ ok: false as const, message: e instanceof Error ? e.message : "The sold units sheet could not be read." }));
  if (!loaded.ok) {
    return (
      <div role="alert" className="flex gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /><p>{loaded.message} Try again in a moment.</p>
      </div>
    );
  }
  return <div className="space-y-6">{toMove}<SoldBoard rows={loaded.rows} canOpenDocs={user.modules.includes("register")} /></div>;
}
