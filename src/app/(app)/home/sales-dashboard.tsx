"use client";

import { useState } from "react";
import { Pencil, Phone } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { Pill } from "@/components/shared/status-badge";
import { formatDate } from "@/lib/dates";
import { mobile, type FollowUp, type FollowUps } from "@/lib/home/follow-ups";
import { byCompany, totalOf, type AgentCount, type Collectible, type PlacelessCar, type SaleUnit } from "@/lib/home/sales-manager";
import type { SalesManagerData } from "@/lib/home/sales-manager-server";
import { pesoAmount } from "@/lib/rules/money";
import { cn } from "@/lib/utils";
import { RemarkForm } from "./remark-form";

type Open = { list: "sales"; agent: string; only?: "sold" | "pending" } | { list: "owed"; company: string } | { list: "cars" } | { list: "calls"; which: keyof FollowUps } | null;

const card = "rounded-3xl p-3 sm:p-4 ring-1 ring-foreground/10";
export const press = "outline-none transition active:brightness-95 focus-visible:ring-3 focus-visible:ring-ring";
export const green = "text-emerald-700 dark:text-emerald-400";
/** A shared sale is half for each agent, as on her tally: 18.3. */
export const count = (n: number) => String(Math.round(n * 10) / 10);
const money = (n: number | null, none: string) => (n === null ? none : pesoAmount(n));
export const day = (iso: string | null) => (iso ? formatDate(iso).replace(/, \d+$/, "") : "No date");
export const cars = (n: number) => `${n} ${n === 1 ? "car" : "cars"}`;

/** The Sales Manager's dashboard (29 Dec 2026): four cards, each a button that opens its list. */
export function SalesDashboard({ name, data }: { name: string; data: SalesManagerData }) {
  const [open, setOpen] = useState<Open>(null);
  const { report, owed, placeless, calls, today } = data;
  const shown = open?.list === "sales" ? !!report : open?.list === "owed" ? !!owed : open?.list === "cars" ? !!placeless : open?.list === "calls" ? !!calls : false;

  return (
    <div className="mx-auto max-w-3xl space-y-3 tabular-nums">
      <PageHeader title={`Hi, ${name}`} />

      {report !== undefined && (
        <section aria-label="Sales report" className={cn(card, "space-y-2.5")}>
          <div className="flex items-baseline justify-between gap-2 px-1">
            <h2 className="text-lg font-bold tracking-tight">Sales report</h2>
            <span className="text-sm text-muted-foreground">As of {formatDate(today)}</span>
          </div>
          {report ? <Agents agents={report.agents} sold={report.sold} pending={report.pending} onOpen={(agent, only) => setOpen({ list: "sales", agent, only })} /> : <Unread what="sold units sheet" />}
        </section>
      )}

      <div className="grid grid-cols-2 gap-3">
        {owed && (
          <button type="button" onClick={() => setOpen({ list: "owed", company: "" })} className={cn(card, press, "flex min-w-0 flex-col gap-1.5 bg-card text-left")}>
            <span className="text-sm leading-tight font-bold">Financing collectibles</span>
            <span className={cn("text-xl font-bold tracking-tight sm:text-2xl", green)}>{pesoAmount(totalOf(owed))}</span>
            {totalOf(owed) === 0 && <span className="text-sm text-muted-foreground">Nothing left to collect.</span>}
            {byCompany(owed).filter((c) => c.total > 0).map((c) => (
              <span key={c.name} className="flex w-full justify-between gap-1 text-[13px]"><span className="truncate text-muted-foreground">{c.name}</span><span className={cn("font-semibold", green)}>{c.total.toLocaleString("en-PH")}</span></span>
            ))}
          </button>
        )}
        {owed === null && <section aria-label="Financing collectibles" className={cn(card, "space-y-1.5")}><h2 className="text-sm font-bold">Financing collectibles</h2><Unread what="sold units sheet" /></section>}
        <section aria-label="Client calls" className={cn(card, "flex min-w-0 flex-col gap-2")}>
          <h2 className="text-sm font-bold">Client calls</h2>
          {calls ? (
            <>
              <CallButton label="Missed" count={calls.missed.length} className={calls.missed.length ? "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300" : "bg-muted"} onClick={() => setOpen({ list: "calls", which: "missed" })} />
              <CallButton label="Due today" count={calls.today.length} className="bg-muted" onClick={() => setOpen({ list: "calls", which: "today" })} />
            </>
          ) : calls === null ? <Unread what="marketing sheet" /> : <p className="grid min-h-24 flex-1 place-items-center rounded-2xl border border-dashed p-3 text-center text-sm text-muted-foreground">Work in progress</p>}
        </section>
      </div>

      {placeless !== undefined && (
        <section aria-label="Inventory tracker" className={cn(card, "space-y-1")}>
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="text-lg font-bold tracking-tight">Inventory tracker</h2>
            {!!placeless?.length && <Pill tone="amber" className="text-sm">{placeless.length} with no location</Pill>}
          </div>
          {placeless === null ? <Unread what="price list" /> : placeless.length === 0 ? <p className="px-1 py-2 text-sm text-muted-foreground">Every car has a location.</p> : <Places cars={placeless.length > 6 ? placeless.slice(0, 5) : placeless} />}
          {placeless && placeless.length > 6 && <button type="button" onClick={() => setOpen({ list: "cars" })} className={cn(press, "h-11 w-full rounded-full bg-muted text-[15px] font-semibold")}>See all {placeless.length}</button>}
        </section>
      )}

      {shown && open?.list === "sales" && <SalesList units={report!.units} agents={report!.agents} open={open} onPick={(agent) => setOpen({ ...open, agent })} onClose={() => setOpen(null)} />}
      {shown && open?.list === "owed" && <OwedList owed={owed!} company={open.company} onPick={(company) => setOpen({ list: "owed", company })} onClose={() => setOpen(null)} />}
      {shown && open?.list === "calls" && <CallList calls={calls!} which={open.which} onPick={(which) => setOpen({ list: "calls", which })} onClose={() => setOpen(null)} />}
      {shown && open?.list === "cars" && (
        <Sheet title="No location" sub={`${cars(placeless!.length)} on the price list`} onClose={() => setOpen(null)}><div className="rounded-2xl bg-card px-3"><Places cars={placeless!} /></div></Sheet>
      )}
    </div>
  );
}

const Unread = ({ what }: { what: string }) => <p role="alert" className="px-1 text-sm text-muted-foreground">The {what} could not be read. Reload to try again.</p>;

function CallButton({ label, count: n, className, onClick }: { label: string; count: number; className: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className={cn(press, "flex min-h-13 flex-1 items-center justify-between rounded-2xl px-3.5 text-[15px] font-semibold", className)}>{label}<span className="text-2xl font-bold">{n}</span></button>;
}

function Agents({ agents, sold, pending, onOpen }: { agents: AgentCount[]; sold: number; pending: number; onOpen: (agent: string, only?: "sold" | "pending") => void }) {
  const half = Math.ceil(agents.length / 2), columns = [agents.slice(0, half), agents.slice(half)];
  const total = cn(press, "flex h-14 items-center justify-between rounded-2xl px-4 font-semibold");
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {columns.map((col, i) => (
          <div key={i} className="space-y-1.5">
            <div aria-hidden className="flex justify-end pr-1 text-[11px] text-muted-foreground"><span className="w-11 text-center">Sold</span><span className="w-10 text-center">Pending</span></div>
            {col.map((a) => (
              <button key={a.name} type="button" onClick={() => onOpen(a.name)} aria-label={`${a.name}: ${count(a.sold)} sold, ${count(a.pending)} pending`} className={cn(press, "flex h-12 w-full items-center rounded-full bg-muted pr-1 pl-3 text-[15px] font-semibold max-[379px]:text-[13px]")}>
                <span className="min-w-0 flex-1 truncate text-left">{a.name}</span>
                <span className="flex w-11 justify-center"><span className="grid h-9 min-w-9 place-items-center rounded-full bg-primary px-1.5 text-sm font-bold text-primary-foreground">{count(a.sold)}</span></span>
                <span className="w-10 text-center text-muted-foreground">{count(a.pending)}</span>
              </button>
            ))}
            {i === 1 && col.length < half && <button type="button" onClick={() => onOpen("")} className={cn(press, "h-12 w-full rounded-full border text-[15px] font-semibold")}>See all units</button>}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onOpen("", "sold")} className={cn(total, "bg-primary text-primary-foreground")}>Total sold<span className="text-2xl font-bold">{sold}</span></button>
        <button type="button" onClick={() => onOpen("", "pending")} className={cn(total, "bg-secondary")}>Pending<span className="text-2xl font-bold">{pending}</span></button>
      </div>
    </>
  );
}

/** A list over the page: from the bottom on a phone, in the middle on a tablet or computer. */
export function Sheet({ title, sub, subClass, onClose, children }: { title: string; sub: string; subClass?: string; onClose: () => void; children: React.ReactNode }) {
  return <ResponsiveDialog open onOpenChange={(o) => { if (!o) onClose(); }} title={title} description={<span className={cn("font-medium", subClass)}>{sub}</span>} className="bg-page tabular-nums" bodyClassName="space-y-4">{children}</ResponsiveDialog>;
}

/** `all`: a first button that clears the choice. */
function Chips({ all, names, picked, onPick }: { all?: string; names: string[]; picked: string; onPick: (name: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {[...(all ? [""] : []), ...names].map((n) => <button key={n} type="button" aria-pressed={picked === n} onClick={() => onPick(n)} className={cn(press, "h-11 rounded-full px-3.5 text-sm font-semibold whitespace-nowrap", picked === n ? "bg-primary text-primary-foreground" : "bg-card")}>{n || all}</button>)}
    </div>
  );
}

export function Row({ car, plate, value, valueClass, tag }: { car: string; plate: string; value: string; valueClass?: string; tag?: string }) {
  return (
    <li className="flex items-center gap-3 border-t py-2.5 first:border-t-0">
      <span className="min-w-0 flex-1"><span className="block text-[15px] leading-snug font-semibold break-words">{car || "Details not filled in yet"}</span><span className="block text-[13px] text-muted-foreground">{plate}</span></span>
      <span className="flex shrink-0 flex-col items-end gap-1"><span className={cn("text-[15px] font-semibold", valueClass)}>{value}</span>{tag && <Pill tone="grey">{tag}</Pill>}</span>
    </li>
  );
}
export const List = ({ children }: { children: React.ReactNode }) => <ul className="rounded-2xl bg-card px-3.5">{children}</ul>;
const Places = ({ cars: list }: { cars: PlacelessCar[] }) => <ul className="px-1">{list.map((c) => <Row key={c.key} car={c.car} plate={c.plate} value={money(c.price, "No price")} />)}</ul>;

function SalesList({ units, agents, open, onPick, onClose }: { units: SaleUnit[]; agents: AgentCount[]; open: { agent: string; only?: "sold" | "pending" }; onPick: (agent: string) => void; onClose: () => void }) {
  const { agent, only } = open, mine = units.filter((u) => !agent || u.agents.includes(agent));
  const groups = [{ name: "Sold", id: "sold", list: mine.filter((u) => u.sold) }, { name: "Pending", id: "pending", list: mine.filter((u) => !u.sold) }].filter((g) => !only || g.id === only);
  const shared = !!agent && mine.some((u) => u.agents.length > 1);
  return (
    <Sheet title={agent ? `${agent}'s units` : only === "sold" ? "Total sold" : only === "pending" ? "Pending" : "Sales report"} sub={`${groups.map((g) => `${g.list.length} ${g.id}`).join(", ")} this month${shared ? ", shared ones included" : ""}`} onClose={onClose}>
      <Chips all="All" names={agents.map((a) => a.name)} picked={agent} onPick={onPick} />
      {groups.map((g) => (
        <section key={g.id} aria-label={g.name} className="space-y-1.5">
          {!only && <h3 className="px-3.5 text-sm font-semibold text-muted-foreground">{g.name}</h3>}
          {g.list.length === 0 ? <p className="px-3.5 text-sm text-muted-foreground">None this month.</p> : (
            <List>{g.list.map((u) => {
              const others = u.agents.filter((a) => a !== agent).join(", ");
              return <Row key={u.key} car={u.car} plate={`${u.plate}, ${day(u.on)}`} value={money(u.price, "No price")} tag={agent ? (others ? `With ${others}` : undefined) : others} />;
            })}</List>
          )}
        </section>
      ))}
    </Sheet>
  );
}

function CallRow({ f, mine, late }: { f: FollowUp; mine?: boolean; late: boolean }) {
  const [writing, setWriting] = useState(false), number = mobile(f.phone), round = cn(press, "grid size-11 shrink-0 place-items-center rounded-full");
  return (
    <li className="border-t py-2.5 first:border-t-0">
      <div className="flex items-center gap-2.5">
        <div className="min-w-0 flex-1">
          <span className="flex items-center gap-2"><span className="min-w-0 flex-1 text-[15px] leading-snug font-semibold break-words">{f.client}</span>{!mine && <span className="text-sm font-semibold">{f.agent || "No agent"}</span>}{f.due && late && <Pill tone="red">{day(f.due)}</Pill>}</span>
          {f.unit && <span className="block text-[13px] font-medium">{f.unit}</span>}
          {f.note && <span className="line-clamp-3 text-[13px] text-muted-foreground">{f.note}</span>}
          {mine && <span className="block text-[13px] text-muted-foreground">{number ?? (f.phone || "No number")}</span>}
        </div>
        {mine && <button type="button" aria-label={`Add a remark for ${f.client}`} aria-expanded={writing} onClick={() => setWriting(!writing)} className={cn(round, "bg-muted")}><Pencil className="size-5" aria-hidden /></button>}
        {mine && number && <a href={`tel:${number}`} aria-label={`Call ${f.client}`} onClick={() => setWriting(true)} className={cn(round, "bg-emerald-600 text-white")}><Phone className="size-5" aria-hidden /></a>}
      </div>
      {writing && <RemarkForm client={f} onDone={() => setWriting(false)} />}
    </li>
  );
}

/** `mine`: a salesperson's own clients, each with a button to call and one to write what was said. */
export function CallList({ calls, which, mine, onPick, onClose }: { calls: FollowUps; mine?: boolean; which: keyof FollowUps; onPick: (which: keyof FollowUps) => void; onClose: () => void }) {
  const list = calls[which], missed = `Missed ${calls.missed.length}`, today = `Due today ${calls.today.length}`;
  const groups: { name: string; list: FollowUp[] }[] = which === "today" ? [{ name: "", list }] : [{ name: "The date has passed", list: list.filter((f) => f.due) }, { name: "No next date set", list: list.filter((f) => !f.due) }].filter((g) => g.list.length);
  return (
    <Sheet title={which === "today" ? "Due today" : "Missed"} sub={`${list.length} ${list.length === 1 ? "client" : "clients"} to call`} subClass={which === "missed" && list.length ? "text-destructive" : undefined} onClose={onClose}>
      <Chips names={[missed, today]} picked={which === "today" ? today : missed} onPick={(n) => onPick(n === today ? "today" : "missed")} />
      {list.length === 0 && <p className="px-3.5 text-sm text-muted-foreground">No one to call.</p>}
      {groups.map((g) => (
        <section key={g.name} aria-label={g.name || "Due today"} className="space-y-1.5">
          {g.name && <h3 className="px-3.5 text-sm font-semibold text-muted-foreground">{g.name}</h3>}
          {g.list.length > 0 && <List>{g.list.map((f) => <CallRow key={f.key} f={f} mine={mine} late={which === "missed"} />)}</List>}
        </section>
      ))}
    </Sheet>
  );
}

function OwedList({ owed, company, onPick, onClose }: { owed: Collectible[]; company: string; onPick: (company: string) => void; onClose: () => void }) {
  const list = owed.filter((c) => !company || c.company === company), due = list.filter((c) => c.sold), waiting = list.filter((c) => !c.sold);
  const rows = (of: Collectible[], valueClass?: string) => <List>{of.map((c) => <Row key={c.key} car={c.car} plate={c.plate} value={money(c.amount, "No amount")} valueClass={valueClass} tag={c.company} />)}</List>;
  return (
    <Sheet title="Financing collectibles" sub={`${pesoAmount(totalOf(list))} still to collect, ${cars(due.length)}`} subClass={green} onClose={onClose}>
      <Chips all="All" names={byCompany(owed).map((c) => c.name)} picked={company} onPick={onPick} />
      {due.length === 0 ? <p className="px-3.5 text-sm text-muted-foreground">Nothing left to collect.</p> : rows(due, green)}
      {waiting.length > 0 && <section aria-label="Reserved" className="space-y-1.5"><h3 className="px-3.5 text-sm font-semibold text-muted-foreground">Reserved, not in the total</h3>{rows(waiting)}</section>}
    </Sheet>
  );
}
