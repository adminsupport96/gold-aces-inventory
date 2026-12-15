"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { Pill, type Tone } from "@/components/shared/status-badge";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { pesoAmount } from "@/lib/rules/money";
import { EMPTY_SOLD_FILTER, filterSold, type SoldFilter, type SoldRow } from "@/lib/sold/rows";

const TONE: Record<string, Tone> = { SOLD: "emerald", RESERVATION: "blue", CANCELLED: "red" };
const peso = (n: number | null) => (n === null ? "—" : pesoAmount(n));
const day = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "—");

/** The sold units sheet, read only: search, status, month and a date range, and each row opens to its payments and buyer. */
export function SoldBoard({ rows, canOpenDocs }: { rows: SoldRow[]; canOpenDocs: boolean }) {
  const [f, setF] = useState<SoldFilter>(EMPTY_SOLD_FILTER);
  const [open, setOpen] = useState<string | null>(null);
  const set = (patch: Partial<SoldFilter>) => setF((x) => ({ ...x, ...patch }));
  const shown = useMemo(() => filterSold(rows, f), [rows, f]);
  const months = useMemo(() => [...new Map(rows.map((r) => [r.monthKey, r.month])).entries()], [rows]);
  const statuses = useMemo(() => [...new Set(rows.map((r) => r.status).filter(Boolean))], [rows]);
  const count = (s: string) => shown.filter((r) => r.status === s).length;
  const soldTotal = shown.filter((r) => r.status === "SOLD").reduce((sum, r) => sum + (r.agreedPrice ?? 0), 0);
  const active = f.q || f.status.length || f.month || f.from || f.to;
  const key = (r: SoldRow) => `${r.monthKey}-${r.no}`;

  const tile = (label: string, value: string | number, sub: string) => (
    <div className="rounded-xl p-3 ring-1 ring-foreground/10 sm:p-4">
      <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{sub}</p>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tile("Sold", count("SOLD"), "in what is shown")}
        {tile("Reservation", count("RESERVATION"), "not paid in full yet")}
        {tile("Cancelled", count("CANCELLED"), "in what is shown")}
        {tile("Sold for", peso(soldTotal), "agreed prices of the sold")}
      </div>

      <div className="space-y-3 rounded-xl p-3 ring-1 ring-foreground/10 sm:p-4">
        <div className="flex flex-wrap items-end gap-2">
          <div className="relative min-w-52 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input aria-label="Search sold units" value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="Search plate, car, buyer, salesperson, source…" className="pl-9" />
          </div>
          <div className="w-44 shrink-0"><NativeSelect aria-label="Month" className="w-full" value={f.month} onChange={(e) => set({ month: e.target.value })}>
            <option value="">Every month</option>{months.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </NativeSelect></div>
          <label className="space-y-1 text-xs text-muted-foreground">Reserved from<Input type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} /></label>
          <label className="space-y-1 text-xs text-muted-foreground">to<Input type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} /></label>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Status">
          {statuses.map((s) => (
            <button key={s} type="button" aria-pressed={f.status.includes(s)} onClick={() => set({ status: f.status.includes(s) ? f.status.filter((x) => x !== s) : [...f.status, s] })} className={`rounded-full border px-3 py-1 text-sm ${f.status.includes(s) ? "border-primary bg-primary/10 font-medium" : "hover:bg-muted"}`}>{s} <span className="text-muted-foreground">{rows.filter((r) => r.status === s).length}</span></button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span>Showing <b className="text-foreground">{shown.length}</b> of {rows.length} rows</span>
          {active ? <button type="button" className="inline-flex items-center gap-1 underline underline-offset-2" onClick={() => setF(EMPTY_SOLD_FILTER)}><X className="size-3.5" /> Clear filters</button> : null}
          <span className="ml-auto">From the sold units sheet, read only. A car reserved in one month and sold in the next is a row in each.</span>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl ring-1 ring-foreground/10">
        <table className="w-full min-w-[60rem] text-sm">
          <thead className="bg-muted/50 text-left text-xs tracking-wide text-muted-foreground uppercase"><tr>{["Month", "Plate", "Car", "Agreed", "Balance", "Reserved", "Status", "Sales", "Release"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
          <tbody className="divide-y">
            {shown.map((r) => (
              <Fragment key={key(r)}>
                <tr className="cursor-pointer hover:bg-muted/40" onClick={() => setOpen(open === key(r) ? null : key(r))} aria-expanded={open === key(r)}>
                  <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">{r.month}</td>
                  <td className="px-3 py-2 font-mono text-xs">{r.plateDisplay}</td>
                  <td className="px-3 py-2 font-medium">{[r.year, r.make, r.model, r.trans].filter(Boolean).join(" ")}</td>
                  <td className="px-3 py-2 tabular-nums">{peso(r.agreedPrice)}</td>
                  <td className="px-3 py-2 tabular-nums">{peso(r.balance)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{day(r.reservedOn)}</td>
                  <td className="px-3 py-2">{r.status ? <Pill tone={TONE[r.status] ?? "grey"}>{r.status}</Pill> : "—"}</td>
                  <td className="px-3 py-2">{r.sales || "—"}</td>
                  <td className="max-w-56 truncate px-3 py-2 text-muted-foreground" title={r.release}>{r.release || "—"}</td>
                </tr>
                {open === key(r) && (
                  <tr className="bg-muted/20"><td colSpan={9} className="px-3 py-3">
                    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
                      {([
                        ["Selling price", peso(r.sellingPrice)], ["Reservation", peso(r.reservation)], ["Partial payment", peso(r.partial)], ["Full payment", `${peso(r.full)}${r.fullPaidOn ? ` · ${day(r.fullPaidOn)}` : ""}`],
                        ["Financing", r.financingFirm ? `${r.financingFirm} ${peso(r.financing)}` : "—"], ["Trade in", r.tradeIn ? `${r.tradeIn} ${peso(r.tradeInAmount)}` : "—"], ["Marketing", r.marketing || "—"], ["Source", r.source || "—"],
                        ["Buyer", r.buyer || "—"], ["Contact", r.contact || "—"], ["Transfer", r.transfer || "—"], ["Release", r.release || "—"],
                      ] as const).map(([k, v]) => <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="break-words">{v}</dd></div>)}
                    </dl>
                    {canOpenDocs && <Link href={`/documents/${r.plate}`} className="mt-3 inline-block text-sm underline underline-offset-2">Open its documents</Link>}
                  </td></tr>
                )}
              </Fragment>
            ))}
            {shown.length === 0 && <tr><td colSpan={9} className="px-3 py-6 text-center text-muted-foreground">No row matches.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
