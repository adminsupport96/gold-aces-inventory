import { SALE_FIELD_NAME } from "@/lib/sales/sections";
import Link from "next/link";
import { ArrowLeftRight, Banknote, CarFront, ChevronRight, CircleAlert, CircleCheck, FolderCheck, Handshake, Wrench } from "lucide-react";
import { Pill, type Tone } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CarFacts } from "@/lib/cars/car-file";
import { formatPeso } from "@/lib/rules/money";
import { PAYMENT_LABEL, type PaymentStatus } from "@/lib/docs/payments";
import { orLabel } from "@/lib/docsbible/or-expiry";
import { STAGE_LABEL, type Transfer } from "@/lib/transfers/model";
import { stepsOf, TRANSFER_STEPS_SHOWN } from "@/lib/transfers/steps";
import { CardIcon } from "./card-icon";
import { carHref, type CarTab } from "./tabs";
import type { CarViewData } from "./types";

const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00+08:00` : iso).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Manila" });
const STATE_TONE: Record<string, Tone> = { Sold: "teal", Reserved: "purple", Onhand: "emerald", "For repair": "red", "Not for sale": "zinc" };

function Block({ title, icon, tint, plate, tab, link, children }: { title: string; icon: React.ReactNode; tint: string; plate: string; tab: CarTab; link?: string; children: React.ReactNode }) {
  return (
    <Card size="sm">
      <CardHeader><CardTitle className="flex items-center justify-between gap-3 relative text-base"><CardIcon tint={tint}>{icon}</CardIcon><span className="flex-1">{title}</span>{/* the whole line is the link */}<Link href={carHref(plate, tab)} className="flex items-center text-sm font-normal text-muted-foreground after:absolute after:-inset-2 hover:text-foreground">{link ?? "Open"}<ChevronRight className="size-4" aria-hidden /></Link></CardTitle></CardHeader>
      <CardContent className="space-y-1.5 text-sm">{children}</CardContent>
    </Card>
  );
}
const Line = ({ k, v }: { k: string; v: React.ReactNode }) => <p className="flex justify-between gap-4 lg:border-b lg:pb-1.5 lg:last:border-0 lg:last:pb-0"><span className="shrink-0 text-muted-foreground">{k}</span><span className="min-w-0 text-right break-words">{v}</span></p>;

/**
 * The first thing on the car's page: where this car stands, in a few lines each, with a way into the tab that has the rest.
 * Status, documents, the sale, the transfer of the originals, repairs, and what needs a person.
 */
export function Overview({ data, facts, sale, steps, approval, canSale, detailsMissing, carDescription, payments, buyerPapers }: {
  data: CarViewData; facts: CarFacts; sale: Transfer | null; steps: Parameters<typeof stepsOf>[0] | null; approval: { at: string | null; by: string | null };
  canSale: boolean; detailsMissing: number; carDescription: string | null;
  /** the payment papers kept for the car: null for the roles that do not see money */
  payments: { count: number; total: number } | null;
  /** how many of the papers for the new owner (OR, CR, PNP clearance, macro-etching) have a copy: null when the roles or the car have no sale side */
  buyerPapers: { have: number; total: number; missing: string[] } | null;
}) {
  const before = data.items.filter((i) => i.stage === "available" && !i.optional), have = before.filter((i) => i.present).length;
  const soldPapers = data.items.filter((i) => i.stage === "sold"), soldHave = soldPapers.filter((i) => i.present).length;
  const state = facts.unit?.stockState ?? null;
  const openRepairs = facts.repairs.filter((r) => r.approval === "approved" && /IN PROGRESS|FOR REPAIR|OPEN|ONGOING/i.test(r.status ?? ""));
  const flaggedFiles = data.files.filter((f) => f.flags.length).length;
  /** what needs a person, and the tab where it is settled */
  const attention: { text: string; tab: CarTab }[] = [
    ...(data.pending ? [{ text: `${data.pending} photo${data.pending === 1 ? "" : "s"} still to scan`, tab: "documents" as const }] : []),
    ...(flaggedFiles ? [{ text: `${flaggedFiles} file${flaggedFiles === 1 ? "" : "s"} with a warning to check`, tab: "documents" as const }] : []),
    ...(data.match === "linked" && before.length - have > 0 ? [{ text: `${before.length - have} paper${before.length - have === 1 ? "" : "s"} missing before the sale`, tab: "documents" as const }] : []),
    ...(state === "Sold" && data.match === "linked" && soldPapers.length && soldHave < soldPapers.length ? [{ text: `${soldPapers.length - soldHave} paper${soldPapers.length - soldHave === 1 ? "" : "s"} missing after the sale`, tab: "payments" as const }] : []),
    ...(detailsMissing ? [{ text: `${detailsMissing} detail${detailsMissing === 1 ? "" : "s"} of the car not filled in`, tab: "details" as const }] : []),
    ...(data.orState.state === "overdue" || data.orState.state === "soon" ? [{ text: `The OR: ${orLabel(data.orState)}`, tab: "documents" as const }] : []),
    ...(canSale && state === "Sold" && !sale ? [{ text: "Sold, but no sale is recorded for this car", tab: "sale" as const }] : []),
    ...(sale?.flags ?? []).map((text) => ({ text, tab: "sale" as const })),
  ];
  const rotations = new Map(data.files.map((f) => [f.id, f.rotation]));
  const thumbs = before.filter((i) => i.present && i.fileIds[0]).slice(0, 4);
  const s = steps ? stepsOf(steps) : null;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 max-lg:gap-3 md:grid-cols-2 xl:grid-cols-3">
        <NeedsPerson plate={data.plate} list={attention} />
        <Block title="Status" icon={<CarFront />} tint="bg-amber-700" plate={data.plate} tab="details" link="Details">
          <p className="flex flex-wrap items-center gap-2">{state ? <Pill tone={STATE_TONE[state] ?? "zinc"}>{state}</Pill> : <Pill tone="zinc">No status</Pill>}
            {facts.unit?.inStock && <Pill tone="zinc">On the sale list</Pill>}{data.match !== "linked" && data.location !== "sold" && <Pill tone="zinc">No folder yet</Pill>}</p>
          {facts.unit?.stateOn && <Line k={state === "Sold" ? "Sold on" : "Since"} v={`${day(facts.unit.stateOn)}${facts.unit.stateFor ? ` · ${facts.unit.stateFor}` : ""}`} />}
          {carDescription && <Line k="Car" v={carDescription} />}
          {facts.unit?.owner && <Line k="Registered owner" v={facts.unit.owner} />}
          {facts.unit?.chassisNo && <Line k="Chassis" v={facts.unit.chassisNo} />}
        </Block>

        <Block title="Documents" icon={<FolderCheck />} tint="bg-blue-600" plate={data.plate} tab="documents">
          {data.match === "linked" ? <>
            {thumbs.length > 0 && <div className="flex gap-2 pb-1.5 max-lg:hidden">{thumbs.map((i) => (
              <Link key={i.key} href={carHref(data.plate, "documents")} title={i.label} className="grid h-16 min-w-0 flex-1 place-items-center overflow-hidden rounded-lg border bg-background">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/docs/file/${i.fileIds[0]}?size=thumb`} alt={i.label} loading="lazy" className="max-h-16 max-w-full object-contain" style={rotations.get(i.fileIds[0]) ? { transform: `rotate(${rotations.get(i.fileIds[0])}deg)` } : undefined} />
              </Link>
            ))}</div>}
            <Line k="Before the sale" v={<>{have} of {before.length} papers in the folder{data.pending ? ` (${data.pending} still to scan)` : ""}</>} />
            {state === "Sold" && soldPapers.length > 0 && <Line k="After the sale" v={`${soldHave} of ${soldPapers.length} papers (the signed AR, the buyer's ID, the deed)`} />}
            <Line k="Approval" v={approval.at ? <span className="text-emerald-800 dark:text-emerald-300">Approved by {approval.by ?? "someone"} on {day(approval.at)}</span> : "Not approved yet"} />
          </> : <p className="text-muted-foreground">No Drive folder yet. Add documents, or link its folder.</p>}
        </Block>

        {canSale ? (
          <Block title="Sale" icon={<Handshake />} tint="bg-green-700" plate={data.plate} tab="sale">
            {sale ? <>
              <Line k={SALE_FIELD_NAME.buyer} v={sale.buyer ?? <span className="text-muted-foreground">not recorded</span>} />
              <Line k={SALE_FIELD_NAME.agreedPrice} v={sale.agreedPrice ? formatPeso(Math.round(sale.agreedPrice * 100)) : <span className="text-muted-foreground">not recorded</span>} />
              <Line k={SALE_FIELD_NAME.soldOn} v={sale.soldOn ? day(sale.soldOn) : <span className="text-muted-foreground">not recorded</span>} />
              <Line k={SALE_FIELD_NAME.sales} v={sale.sales ?? <span className="text-muted-foreground">not recorded</span>} />
              {sale.dealId && <Line k="Deal" v={data.dealLinks ? <Link href={`/deals/${sale.dealId}`} className="underline underline-offset-2">{sale.dealNo ?? "open the deal"}</Link> : (sale.dealNo ?? "")} />}
            </> : <p className="text-muted-foreground">No sale is recorded for this car.</p>}
          </Block>
        ) : data.deal && (
          <Block title="Sale" icon={<Handshake />} tint="bg-green-700" plate={data.plate} tab="documents" link="Sold papers">
            <Line k="Buyer" v={data.deal.buyerName} /><Line k="Deal" v={data.dealLinks ? <Link href={`/deals/${data.deal.id}`} className="underline underline-offset-2">{data.deal.dealNo}</Link> : data.deal.dealNo} />
          </Block>
        )}

        {canSale && payments && (
          <Block title="Payments" icon={<Banknote />} tint="bg-teal-700" plate={data.plate} tab="payments" link={sale ? "Papers" : "Add the sale"}>
            {sale ? <>
              <p className="flex flex-wrap items-center gap-2">{sale.paymentStatus ? <Pill tone={sale.paymentStatus === "unpaid" ? "red" : sale.paymentStatus === "partial" ? "amber" : sale.paymentStatus === "loan_released" ? "teal" : "emerald"}>{PAYMENT_LABEL[sale.paymentStatus as PaymentStatus]}</Pill> : <Pill tone="zinc">Payment status not set</Pill>}</p>
              <Line k="Papers" v={payments.count ? `${payments.count} payment ${payments.count === 1 ? "paper" : "papers"}${payments.total > 0 ? ` · ${formatPeso(Math.round(payments.total * 100))} written on them` : ""}` : <span className="text-muted-foreground">none added yet</span>} />
            </> : <p className="text-muted-foreground">No sale yet. Add the sale to track its payments.</p>}
          </Block>
        )}

        {canSale && TRANSFER_STEPS_SHOWN && (
          <Block title="Transfer of the originals" icon={<ArrowLeftRight />} tint="bg-violet-600" plate={data.plate} tab="sale">
            {sale && s ? <>
              <p className="flex flex-wrap items-center gap-2"><Pill tone={sale.stage === "delivered" ? "emerald" : sale.stage === "cancelled" ? "red" : "blue"}>{STAGE_LABEL[sale.stage]}</Pill>{s.next && <span className="text-xs text-muted-foreground">next: {s.steps.find((x) => x.key === s.next)?.label.toLowerCase()}</span>}</p>
              <ol className="flex flex-wrap gap-1" aria-label="Steps">{s.steps.map((x) => <li key={x.key} className={`rounded-full px-2 py-0.5 text-[11px] ${x.done ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200" : "bg-muted text-muted-foreground"}`}>{x.label}</li>)}</ol>
              {buyerPapers && <Line k="Buyer's papers" v={<span className={buyerPapers.have === buyerPapers.total ? "text-emerald-800 dark:text-emerald-300" : undefined}>{buyerPapers.have} of {buyerPapers.total} copied{buyerPapers.missing.length > 0 && buyerPapers.have > 0 ? `, missing ${buyerPapers.missing.join(", ")}` : ""}</span>} />}
              {sale.originalsAt && <Line k="Originals" v={sale.originalsAt.replace("at Gold Aces", "at the office")} />}{sale.liaison && <Line k="Liaison" v={sale.liaison} />}
            </> : <p className="text-muted-foreground">Nothing to transfer yet.</p>}
          </Block>
        )}

        <Block title="Repairs" icon={<Wrench />} tint="bg-red-600" plate={data.plate} tab="details" link="Details">
          {openRepairs.length ? <ul className="space-y-1">{openRepairs.map((r) => <li key={r.id}>{r.problem ?? "A repair"} <Pill tone="amber">{r.status}</Pill>{r.dueOn && <span className="text-xs text-muted-foreground"> · due {day(r.dueOn)}</span>}</li>)}</ul>
            : <p className="text-muted-foreground">{facts.repairs.length ? `${facts.repairs.length} past repair${facts.repairs.length === 1 ? "" : "s"}, none open.` : "No repairs."}</p>}
        </Block>
      </div>
    </div>
  );
}

/** First on the page: what needs a person, each line a way to where it is settled. */
function NeedsPerson({ plate, list }: { plate: string; list: { text: string; tab: CarTab }[] }) {
  return (
    <Card size="sm" className={list.length ? "col-span-full ring-amber-300/60" : "col-span-full"}>
      <CardHeader><CardTitle className="flex items-center gap-3 text-base"><CardIcon tint={list.length ? "bg-amber-600" : "bg-emerald-600"}>{list.length ? <CircleAlert /> : <CircleCheck />}</CardIcon>Needs a person</CardTitle></CardHeader>
      <CardContent className="text-sm">
        {list.length ? <ul className="max-lg:divide-y lg:flex lg:flex-wrap lg:gap-2">{list.map((a) => (
          <li key={a.text}><Link href={carHref(plate, a.tab)} className="flex min-h-11 items-center gap-1.5 lg:min-h-0 lg:rounded-full lg:bg-background lg:py-1.5 lg:pr-2 lg:pl-3.5 lg:ring-1 lg:ring-border lg:hover:bg-accent"><span className="flex-1">{a.text}</span><ChevronRight className="size-4 text-muted-foreground" aria-hidden /></Link></li>
        ))}</ul> : <p className="text-muted-foreground">Nothing needs attention on this car.</p>}
      </CardContent>
    </Card>
  );
}
