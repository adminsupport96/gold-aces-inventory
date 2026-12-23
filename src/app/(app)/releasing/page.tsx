import { Suspense } from "react";
import { CircleCheck, Hourglass } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { CarName } from "@/components/shared/car-name";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/auth";
import { formatPlate } from "@/lib/cars/standards";
import { formatManilaDateTime } from "@/lib/dates";
import { loadReleasing, type ReleasingRow } from "@/lib/sold/to-move-server";
import { CardIcon } from "../documents/[plate]/card-icon";
import { GivenButton } from "./given-button";

export default function ReleasingPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Releasing docs" description="Give the papers to the salesperson, then mark them here." />
      <Suspense fallback={<PageSkeleton />}><Content /></Suspense>
    </div>
  );
}

const Car = ({ r }: { r: ReleasingRow }) => (
  <CarName body={r.body} name={r.car} plate={formatPlate(r.plate)} href={`/documents/${r.plate}`} />
);

async function Content() {
  await requireModule("transfer"); // Documentation and the Admins: who hands the originals over
  const { waiting, given } = await loadReleasing();
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-3"><CardIcon tint="bg-orange-600"><Hourglass /></CardIcon>Waiting ({waiting.length})</CardTitle></CardHeader>
        <CardContent>
          {waiting.length ? <ul className="-my-3 divide-y text-sm">{waiting.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="space-y-1"><Car r={r} /><p className="text-muted-foreground sm:pl-14">Asked by <b className="text-foreground">{r.reportedBy}</b> on {formatManilaDateTime(r.reportedAt)}</p>{r.note && <p className="text-muted-foreground sm:pl-14">Note: {r.note}</p>}</div>
              <GivenButton id={r.id} plate={r.plate} to={r.reportedBy} />
            </li>))}</ul>
            : <p className="text-sm text-muted-foreground">Nothing waiting. Requests from salespeople show here.</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-3"><CardIcon tint="bg-emerald-600"><CircleCheck /></CardIcon>Given</CardTitle></CardHeader>
        <CardContent>
          {given.length ? <ul className="-my-3 divide-y text-sm">{given.map((r) => (
            <li key={r.id} className="space-y-1 py-3"><Car r={r} /><p className="text-muted-foreground sm:pl-14">Given to <b className="text-foreground">{r.reportedBy}</b> on {formatManilaDateTime(r.releasedAt!)} by {r.releasedBy}</p></li>))}</ul>
            : <p className="text-sm text-muted-foreground">None yet.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
