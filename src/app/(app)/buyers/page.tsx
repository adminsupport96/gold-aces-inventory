import { Suspense } from "react";
import Link from "next/link";
import { TriangleAlert, Users } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireModule } from "@/lib/auth";
import { showMobile } from "@/lib/buyers/model";
import { listBuyers } from "@/lib/buyers/server";
import { listSellers } from "@/lib/docs/sellers";
import { formatManilaDateTime } from "@/lib/dates";
import { seesBuyers, seesSellers } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { CardIcon } from "../documents/[plate]/card-icon";

// Buyers & Sellers (21 Dec 2026): the clients in one page, a tab each. Buyers are registered from New receipt; sellers are the cars' registered owners.

export default function ClientsPage({ searchParams }: PageProps<"/buyers">) {
  return (
    <div className="space-y-6">
      <PageHeader title="Buyers & Sellers" description="Buyers from receipts, sellers from each car." />
      <Suspense fallback={<PageSkeleton />}><Content searchParams={searchParams} /></Suspense>
    </div>
  );
}

const Problem = ({ message }: { message: string }) => (
  <div role="alert" className="flex gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
    <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /><p>{message}</p>
  </div>
);

async function Content({ searchParams }: { searchParams: PageProps<"/buyers">["searchParams"] }) {
  const user = await requireModule("buyers");
  const tabs = [...(seesBuyers(user.role) ? (["buyers"] as const) : []), ...(seesSellers(user.role) ? (["sellers"] as const) : [])];
  const asked = (await searchParams).tab;
  const tab = tabs.find((t) => t === asked) ?? tabs[0];
  if (!tab) return <Problem message="Your role does not see buyers or sellers." />;
  return (
    <div className="space-y-4">
      {tabs.length > 1 && (
        <nav aria-label="Buyers or sellers" className="inline-flex rounded-full bg-secondary p-0.5">
          {tabs.map((t) => <Link key={t} href={`/buyers?tab=${t}`} aria-current={t === tab ? "page" : undefined} className={cn("rounded-full px-5 py-1.5 text-sm font-medium", t === tab ? "bg-card text-foreground shadow-sm dark:bg-zinc-500" : "text-muted-foreground hover:text-foreground")}>{t === "buyers" ? "Buyers" : "Sellers"}</Link>)}
        </nav>
      )}
      {tab === "buyers" ? <Buyers /> : <Sellers />}
    </div>
  );
}

async function Buyers() {
  const loaded = await listBuyers().then((rows) => ({ ok: true as const, rows }), (e: unknown) => ({ ok: false as const, message: e instanceof Error ? e.message : "The buyers list could not be read." }));
  if (!loaded.ok) return <Problem message={loaded.message} />;
  const rows = loaded.rows;
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-3"><CardIcon tint="bg-blue-600"><Users /></CardIcon>{rows.length} {rows.length === 1 ? "buyer" : "buyers"}</CardTitle></CardHeader>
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
        ) : <p className="text-sm text-muted-foreground">No buyers yet. Add one from Sell a car.</p>}
      </CardContent>
    </Card>
  );
}

async function Sellers() {
  const loaded = await listSellers().then((rows) => ({ ok: true as const, rows }), (e: unknown) => ({ ok: false as const, message: e instanceof Error ? e.message : "The sellers could not be read." }));
  if (!loaded.ok) return <Problem message={loaded.message} />;
  const rows = loaded.rows;
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-3"><CardIcon tint="bg-violet-600"><Users /></CardIcon>{rows.length} {rows.length === 1 ? "seller" : "sellers"}</CardTitle></CardHeader>
      <CardContent>
        {rows.length ? (
          <Table>
            <TableHeader><TableRow>
              <TableHead>Seller</TableHead><TableHead>Car</TableHead><TableHead>Owner&apos;s ID</TableHead><TableHead>Contact</TableHead><TableHead>Email</TableHead><TableHead>Owner&apos;s address</TableHead><TableHead>Arrived</TableHead>
            </TableRow></TableHeader>
            <TableBody>{rows.map((r) => (
              <TableRow key={`${r.plate} ${r.name}`}>
                <TableCell className="font-medium">{r.name || <span className="text-muted-foreground">Not named yet</span>}{r.owner && r.owner !== r.name && <span className="block text-xs font-normal text-muted-foreground">Owner on the CR: {r.owner}</span>}</TableCell>
                <TableCell><Link href={`/documents/${r.plate}?tab=documents#seller`} className="hover:underline"><span className="font-mono">{r.plate}</span>{r.car && <span className="text-muted-foreground"> · {r.car}</span>}</Link></TableCell>
                <TableCell className="whitespace-normal">{r.idType || r.idNo ? <>{r.idType}{r.idNo && <span className="font-mono"> {r.idNo}</span>}{r.idExpiry && <span className="block text-xs text-muted-foreground">expires {r.idExpiry}</span>}</> : <span className="text-muted-foreground">—</span>}</TableCell>
                <TableCell>{r.contact ? <a href={`tel:${r.contact}`} className="font-mono hover:underline">{r.contact}</a> : <span className="text-muted-foreground">—</span>}</TableCell>
                <TableCell>{r.email ? <a href={`mailto:${r.email}`} className="hover:underline">{r.email}</a> : <span className="text-muted-foreground">—</span>}</TableCell>
                <TableCell className="min-w-56 whitespace-normal">{r.address ?? <span className="text-muted-foreground">—</span>}</TableCell>
                <TableCell className="text-muted-foreground">{r.arrived ?? "—"}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        ) : <p className="text-sm text-muted-foreground">No sellers yet. They come from each car&apos;s CR.</p>}
      </CardContent>
    </Card>
  );
}
