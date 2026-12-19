import { Suspense } from "react";
import { TRANSFER_STEPS_SHOWN } from "@/lib/transfers/steps";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { Button } from "@/components/ui/button";
import { requireModule } from "@/lib/auth";
import { pageNote } from "@/lib/page-notes";
import { addsCars, isAdmin, seesSales } from "@/lib/roles";
import { loadUnified } from "@/lib/docsbible/unified-server";
import { getSettings } from "@/lib/data";
import { docsDb } from "@/lib/docsbible/review-server";
import { listSavedCopies } from "@/lib/docsbible/export-server";
import { DocumentsBoard } from "./documents-board";
import { SheetOnlyCars } from "./sheet-only-cars";

export default function DocumentsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Car documents" description="Every car's papers in one place: the list with quick information, or the table that looks like the old sheet. Click a car for its photos and details." />
      <Suspense fallback={<PageSkeleton />}><Content /></Suspense>
    </div>
  );
}

async function Content() {
  const user = await requireModule("register"); // inside Suspense: reading the signed-in person is request data
  const role = user.role, canAct = user.modules.includes("documents");
  const [{ rows }, open, copies, settings] = await Promise.all([ // the table view's data (every column of every car) is not sent: it is read when the table is opened
    loadUnified(),
    docsDb().from("docs_review_items").select("id", { count: "exact", head: true }).eq("status", "open"),
    isAdmin(role) ? listSavedCopies().catch(() => []) : Promise.resolve([]),
    getSettings(),
  ]);
  return (
    <div className="space-y-4">
      <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">{pageNote("documents", role, settings.print.transmittalReceiver || undefined)}</p>
      {(canAct || seesSales(role)) && <div className="flex flex-wrap gap-2">
        {canAct && TRANSFER_STEPS_SHOWN && <Button variant="outline" nativeButton={false} render={<Link href="/documents/handoff" />}>Documents on handoff</Button>}
      </div>}
      <Suspense fallback={null}><SheetOnlyCars canAct={canAct && addsCars(role)} /></Suspense>
      <DocumentsBoard rows={rows} role={role} canAct={canAct} openDecisions={open.count ?? 0} />
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Button size="sm" variant="outline" nativeButton={false} render={<a href="/api/docs-bible/export" download />}>Download as CSV (sheet layout)</Button>
        <span className="text-muted-foreground">Opens in Google Sheets or Excel with the same columns as the old sheet.</span>
      </div>
      {isAdmin(role) && (
        <details className="rounded-lg border p-3 text-sm">
          <summary className="cursor-pointer font-medium">Saved copies ({copies.length})</summary>
          <p className="mt-2 text-muted-foreground">One copy is saved every day and kept for 30 days.</p>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">{copies.map((c) => <li key={c.name}><a className="underline underline-offset-2" href={`/api/docs-bible/export?copy=${encodeURIComponent(c.name)}`}>{c.name}</a>{c.size ? <span className="text-muted-foreground"> · {Math.round(c.size / 1024)} KB</span> : null}</li>)}</ul>
          {copies.length === 0 && <p className="mt-2 text-muted-foreground">Today&apos;s copy is saved when someone first opens Car documents, Car Inventory or Sold units today.</p>}
        </details>
      )}
    </div>
  );
}
