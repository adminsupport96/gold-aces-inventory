import { Suspense } from "react";
import { TRANSFER_STEPS_SHOWN } from "@/lib/transfers/steps";
import Link from "next/link";
import { Download, History } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { Button } from "@/components/ui/button";
import { requireModule } from "@/lib/auth";
import { addsCars, isAdmin } from "@/lib/roles";
import { loadUnified } from "@/lib/docsbible/unified-server";
import { docsDb } from "@/lib/docsbible/review-server";
import { listSavedCopies } from "@/lib/docsbible/export-server";
import { FoldCard } from "./[plate]/fold-card";
import { DocumentsBoard } from "./documents-board";
import { DocsSheetProblems } from "./docs-sheet-problems";
import { SheetOnlyCars } from "./sheet-only-cars";

export default function DocumentsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Documents" description="Every car's papers in one place. Click a car to open it." />
      <Suspense fallback={<PageSkeleton />}><Content /></Suspense>
    </div>
  );
}

async function Content() {
  const user = await requireModule("register"); // inside Suspense: reading the signed-in person is request data
  const role = user.role, canAct = user.modules.includes("documents");
  const [{ rows }, open, copies] = await Promise.all([ // the table view's data (every column of every car) is not sent: it is read when the table is opened
    loadUnified(),
    docsDb().from("docs_review_items").select("id", { count: "exact", head: true }).eq("status", "open"),
    isAdmin(role) ? listSavedCopies().catch(() => []) : Promise.resolve([]),
  ]);
  return (
    <div className="space-y-4">
      {canAct && TRANSFER_STEPS_SHOWN && <Button variant="outline" nativeButton={false} render={<Link href="/documents/handoff" />}>Documents on handoff</Button>}
      <Suspense fallback={null}><DocsSheetProblems /></Suspense>
      <Suspense fallback={null}><SheetOnlyCars canAct={canAct && addsCars(role)} /></Suspense>
      <DocumentsBoard rows={rows} role={role} canAct={canAct} openDecisions={open.count ?? 0} />
      <Button size="sm" variant="outline" nativeButton={false} render={<a href="/api/docs-bible/export" download />}><Download /> Download as CSV (sheet layout)</Button>
      {isAdmin(role) && (
        <FoldCard id="saved-copies" icon={<History />} tint="bg-zinc-500" title="Saved copies" end={<span className="text-sm text-muted-foreground">{copies.length}</span>}><div className="px-4 text-sm">
          <p className="text-muted-foreground">One copy is saved every day and kept for 30 days.</p>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">{copies.map((c) => <li key={c.name}><a className="underline underline-offset-2" href={`/api/docs-bible/export?copy=${encodeURIComponent(c.name)}`}>{c.name}</a>{c.size ? <span className="text-muted-foreground"> · {Math.round(c.size / 1024)} KB</span> : null}</li>)}</ul>
          {copies.length === 0 && <p className="mt-2 text-muted-foreground">Today&apos;s copy is saved when someone first opens Documents, Car Inventory or Sold units.</p>}
        </div></FoldCard>
      )}
    </div>
  );
}
