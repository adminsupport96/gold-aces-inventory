import { Suspense } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/auth";
import { formatPlate } from "@/lib/cars/standards";
import { formatManilaDateTime } from "@/lib/dates";
import { loadReleasing, type ReleasingRow } from "@/lib/sold/to-move-server";
import { GivenButton } from "./given-button";

export default function ReleasingPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Releasing docs" description="Sold cars whose papers a salesperson asked for. Give the originals to the salesperson, then mark it here." />
      <Suspense fallback={<PageSkeleton />}><Content /></Suspense>
    </div>
  );
}

const Car = ({ r }: { r: ReleasingRow }) => (
  <Link href={`/documents/${r.plate}`} className="font-medium hover:underline"><span className="font-mono">{formatPlate(r.plate)}</span>{r.car && <span className="text-muted-foreground"> · {r.car}</span>}</Link>
);

async function Content() {
  await requireModule("transfer"); // Documentation and the Admins: who hands the originals over
  const { waiting, given } = await loadReleasing();
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader><CardTitle>Waiting ({waiting.length})</CardTitle></CardHeader>
        <CardContent>
          {waiting.length ? <ul className="divide-y text-sm">{waiting.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="space-y-0.5"><Car r={r} /><p className="text-muted-foreground">Asked by <b className="text-foreground">{r.reportedBy}</b> on {formatManilaDateTime(r.reportedAt)}</p>{r.note && <p className="text-muted-foreground">Note: {r.note}</p>}</div>
              <GivenButton id={r.id} plate={r.plate} to={r.reportedBy} />
            </li>))}</ul>
            : <p className="text-sm text-muted-foreground">Nothing waiting. When a salesperson asks for a sold car&apos;s releasing docs, it shows here.</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Given</CardTitle></CardHeader>
        <CardContent>
          {given.length ? <ul className="divide-y text-sm">{given.map((r) => (
            <li key={r.id} className="space-y-0.5 py-3"><Car r={r} /><p className="text-muted-foreground">Given to <b className="text-foreground">{r.reportedBy}</b> on {formatManilaDateTime(r.releasedAt!)} by {r.releasedBy}</p></li>))}</ul>
            : <p className="text-sm text-muted-foreground">None yet.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
