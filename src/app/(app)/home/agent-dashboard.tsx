"use client";

import { useState } from "react";
import { Banknote, Hourglass, Phone, PhoneMissed, Trophy, type LucideIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import type { AgentData } from "@/lib/home/agent-server";
import { totalOf, type Collectible, type SaleUnit } from "@/lib/home/sales-manager";
import { pesoAmount } from "@/lib/rules/money";
import { cn } from "@/lib/utils";
import { CallList, cars, count, day, green, List, press, Row, Sheet } from "./sales-dashboard";

type Open = "pending" | "missed" | "sold" | "today" | "owed" | null;

/** A salesperson's own dashboard (29 Dec 2026): five tiles in the look of the iPhone's Reminders, each a button that opens its list. */
export function AgentDashboard({ name, data }: { name: string; data: AgentData | null }) {
  const [open, setOpen] = useState<Open>(null), close = () => setOpen(null);
  if (!data) return <div className="mx-auto max-w-3xl"><PageHeader title={`Hi, ${name}`} /><p className="text-muted-foreground">Your account is not linked to a sales agent yet. Ask the Admin.</p></div>;
  const { agent, sales, owed, calls, batting } = data;
  const unread = "Could not be read. Reload.", noCalls = calls === null ? unread : calls ? undefined : "Work in progress";
  const others = (agents: string[]) => { const o = agents.filter((a) => a !== agent); return o.length ? `with ${o.join(", ")}` : undefined; };

  return (
    <div className="mx-auto max-w-3xl space-y-3 tabular-nums">
      <PageHeader title={`Hi, ${agent}`} />
      <div className="grid grid-cols-2 gap-3">
        <Tile wide icon={Hourglass} tint="bg-orange-600" label="Pending units" value={sales?.pending.length} sub={sales ? undefined : unread} onClick={() => setOpen("pending")}>
          {!!sales?.pending.length && (
            <span className="mt-2 block">
              {sales.pending.slice(0, 3).map((u) => <span key={u.key} className="flex justify-between gap-3 border-t py-2 text-[15px] last:pb-0"><span className="truncate font-medium">{u.car}</span><span className="shrink-0 text-muted-foreground">{u.plate}</span></span>)}
            </span>
          )}
        </Tile>
        <Tile icon={PhoneMissed} tint={calls?.missed.length ? "bg-white/20" : "bg-red-600"} label="Missed clients" value={calls?.missed.length} sub={noCalls} className={calls?.missed.length ? "bg-red-700 text-white" : undefined} onClick={() => setOpen("missed")} />
        <Tile icon={Trophy} tint="bg-amber-700" label="Sold units" value={sales ? count(sales.soldCount) : undefined} sub={!sales ? unread : batting !== null ? `${batting}% batting avg.` : undefined} onClick={() => setOpen("sold")} />
        <Tile icon={Phone} tint="bg-blue-600" label="Due today" value={calls?.today.length} sub={noCalls} onClick={() => setOpen("today")} />
        <Tile icon={Banknote} tint="bg-emerald-700" label="To collect" value={owed?.length} sub={owed ? pesoAmount(totalOf(owed)) : unread} subClass={owed ? cn("font-semibold", green) : undefined} onClick={() => setOpen("owed")} />
      </div>

      {open === "pending" && sales && <Units title="Pending units" list={sales.pending} none="No pending units." line={(u) => [u.plate, u.buyer, others(u.agents)]} value={(u) => u.stage || "Reserved"} onClose={close} />}
      {open === "sold" && sales && <Units title="Sold units" note={sales.soldCount === sales.sold.length ? "" : `, ${count(sales.soldCount)} after sharing`} list={sales.sold} none="No sold units this month yet." line={(u) => [u.plate, others(u.agents)]} value={(u) => day(u.on)} onClose={close} />}
      {(open === "missed" || open === "today") && calls && <CallList mine calls={calls} which={open} onPick={setOpen} onClose={close} />}
      {open === "owed" && owed && <Owed list={owed} onClose={close} />}
    </div>
  );
}

function Tile({ icon: Icon, tint, label, value, sub, subClass, wide, className, onClick, children }: { icon: LucideIcon; tint: string; label: string; value?: number | string; sub?: string; subClass?: string; wide?: boolean; className?: string; onClick: () => void; children?: React.ReactNode }) {
  return (
    <button type="button" disabled={value === undefined} onClick={onClick} className={cn(press, "flex min-w-0 flex-col rounded-3xl bg-card p-3.5 text-left ring-1 ring-foreground/10", wide ? "col-span-2" : "min-h-32", className)}>
      <span className="flex w-full items-center justify-between"><span className={cn("grid size-9 place-items-center rounded-full text-white", tint)}><Icon className="size-5" aria-hidden /></span><span className="text-3xl font-bold tracking-tight">{value}</span></span>
      <span className="mt-2 text-base font-semibold">{label}</span>
      {sub && <span className={cn("text-sm", subClass ?? "text-muted-foreground")}>{sub}</span>}
      {children}
    </button>
  );
}

function Units({ title, note = "", list, none, line, value, onClose }: { title: string; note?: string; list: SaleUnit[]; none: string; line: (u: SaleUnit) => (string | undefined)[]; value: (u: SaleUnit) => string; onClose: () => void }) {
  return (
    <Sheet title={title} sub={cars(list.length) + note} onClose={onClose}>
      {list.length ? <List>{list.map((u) => <Row key={u.key} car={u.car} plate={line(u).filter(Boolean).join(", ")} value={value(u)} valueClass="max-w-36 text-right text-sm font-medium text-muted-foreground" />)}</List> : <p className="px-3.5 text-sm text-muted-foreground">{none}</p>}
    </Sheet>
  );
}

function Owed({ list, onClose }: { list: Collectible[]; onClose: () => void }) {
  return (
    <Sheet title="Financing to collect" sub={`${pesoAmount(totalOf(list))}, ${cars(list.length)}`} subClass={green} onClose={onClose}>
      {list.length ? <List>{list.map((c) => <Row key={c.key} car={c.car} plate={c.plate} value={c.amount === null ? "No amount" : pesoAmount(c.amount)} valueClass={green} tag={c.company} />)}</List> : <p className="px-3.5 text-sm text-muted-foreground">Nothing left to collect.</p>}
    </Sheet>
  );
}
