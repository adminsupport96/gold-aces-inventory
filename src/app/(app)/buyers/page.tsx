import { Suspense } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireModule } from "@/lib/auth";
import { showMobile } from "@/lib/buyers/model";
import { listBuyers } from "@/lib/buyers/server";
import { formatManilaDateTime } from "@/lib/dates";

export default function BuyersPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Buyers" description="Every registered buyer: contact details, whether they want promotions, and their deals." />
      <Suspense fallback={<PageSkeleton />}><Content /></Suspense>
    </div>
  );
}

async function Content() {
  await requireModule("buyers");
  const loaded = await listBuyers().then((rows) => ({ ok: true as const, rows }), (e: unknown) => ({ ok: false as const, message: e instanceof Error ? e.message : "The buyers list could not be read." }));
  if (!loaded.ok) {
    return (
      <div role="alert" className="flex gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /><p>{loaded.message}</p>
      </div>
    );
  }
  const rows = loaded.rows;
  return (
    <Card>
      <CardHeader><CardTitle>{rows.length} {rows.length === 1 ? "buyer" : "buyers"}</CardTitle></CardHeader>
      <CardContent>
        {rows.length ? (
          <Table>
            <TableHeader><TableRow>
              <TableHead>Name</TableHead><TableHead>Mobile</TableHead><TableHead>Email</TableHead><TableHead>Address</TableHead><TableHead>Promotions</TableHead><TableHead>Registered</TableHead><TableHead>Deals</TableHead>
            </TableRow></TableHeader>
            <TableBody>{rows.map((b) => (
              <TableRow key={b.id}>
                <TableCell className="font-medium">{b.fullName}</TableCell>
                <TableCell><a href={`tel:${b.mobile}`} className="font-mono hover:underline">{showMobile(b.mobile)}</a></TableCell>
                <TableCell><a href={`mailto:${b.email}`} className="hover:underline">{b.email}</a></TableCell>
                <TableCell className="min-w-56 whitespace-normal">{b.address}</TableCell>
                <TableCell>{b.promoOk ? <span className="font-medium text-emerald-700 dark:text-emerald-400">Yes</span> : <span className="text-muted-foreground">No</span>}</TableCell>
                <TableCell className="text-muted-foreground">{formatManilaDateTime(b.createdAt)}{b.createdByName && <> by {b.createdByName}</>}</TableCell>
                <TableCell>{b.deals.length ? <span className="flex flex-wrap gap-x-2">{b.deals.map((d) => <Link key={d.id} href={`/deals/${d.id}`} className="font-mono hover:underline">{d.dealNo}</Link>)}</span> : "—"}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        ) : <p className="text-sm text-muted-foreground">No buyers yet. They are registered from New receipt (New buyer).</p>}
      </CardContent>
    </Card>
  );
}
