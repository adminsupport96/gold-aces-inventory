"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, FolderSync, Loader2, Rows3, Search, SlidersHorizontal, Table2, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/shared/empty-state";
import { Pill } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { GridRow, Role } from "@/lib/docsbible/grid";
import { orLabel } from "@/lib/docsbible/or-expiry";
import { PAYMENT_LABEL, PAYMENT_STATUSES, type PaymentStatus } from "@/lib/docs/payments";
import { seesSales } from "@/lib/roles";
import { PAGE_SIZE, pageRange } from "@/lib/search";
import { CHIPS, filterUnified, FOLDER_FILTERS, inYear, STAGES, yearsOf, type ChipKey, type FolderFilter, type UnifiedRow } from "@/lib/docsbible/unified";
import { cn } from "@/lib/utils";
import { CarOutline } from "../cars/car-art";
import { DocsGrid } from "../docs-bible/docs-grid";
import { loadGridAction } from "../docs-bible/actions";
import { refreshFoldersAction } from "./actions";

const segment = (on: boolean) => cn("flex items-center gap-1.5 rounded-md px-3 py-1 text-sm lg:rounded-full lg:px-4 lg:py-1.5 lg:font-medium", on ? "bg-primary text-primary-foreground lg:bg-card lg:text-foreground lg:shadow-sm dark:lg:bg-zinc-500" : "max-lg:hover:bg-muted");

/** The Car documents module: the same cars as a list (quick information, click to open) or as the table that looks like the old sheet. */
export function DocumentsBoard({ rows, role, canAct, openDecisions }: { rows: UnifiedRow[]; role: Role; canAct: boolean; openDecisions: number }) {
  const router = useRouter();
  const [view, setView] = useState<"list" | "table">("list");
  // the table (every column of every car) is read when it is opened, fresh each time, so the list opens quickly
  const [grid, setGrid] = useState<GridRow[] | null | undefined>(undefined);
  const openTable = () => { setView("table"); setGrid(undefined); loadGridAction().then(setGrid, () => setGrid(null)); };
  const [chip, setChip] = useState<ChipKey>("all");
  const [q, setQ] = useState("");
  const [attention, setAttention] = useState(false);
  const [folder, setFolder] = useState<FolderFilter>("all");
  const [orDue, setOrDue] = useState(false);
  const [pay, setPay] = useState<"all" | PaymentStatus>("all");
  const [year, setYear] = useState("all");
  const years = useMemo(() => yearsOf(rows), [rows]);
  const money = seesSales(role); // payments are money: Online Marketing does not see them
  const [pending, start] = useTransition();
  const count = (k: ChipKey) => filterUnified(rows, k, "", false, folder, orDue).length;
  const inFolder = (k: FolderFilter) => filterUnified(rows, "all", "", false, k).length;
  const shown = useMemo(() => filterUnified(rows, chip, q, attention, folder, orDue).filter((r) => (pay === "all" || r.payment === pay) && inYear(r, year)), [rows, chip, q, attention, folder, orDue, pay, year]);
  // the page belongs to its filters: any other search or filter starts at page 1 again
  const filters = [chip, q, attention, folder, orDue, pay, year].join("|"), pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const [at, setAt] = useState({ filters, page: 1 });
  const page = at.filters === filters ? Math.min(at.page, pages) : 1, [first, last] = pageRange(page);
  const listTop = useRef<HTMLUListElement>(null);
  const go = (to: number) => { setAt({ filters, page: to }); listTop.current?.scrollIntoView({ block: "start" }); };
  const [filtersOpen, setFiltersOpen] = useState(false);
  const active = [
    ...(year !== "all" ? [{ label: year === "none" ? "No arrival date" : `Arrived in ${year}`, clear: () => setYear("all") }] : []),
    ...(folder !== "all" ? [{ label: FOLDER_FILTERS.find((f) => f.key === folder)!.label, clear: () => setFolder("all") }] : []),
    ...(pay !== "all" ? [{ label: PAYMENT_LABEL[pay], clear: () => setPay("all") }] : []),
    ...(attention ? [{ label: "Needs attention", clear: () => setAttention(false) }] : []),
    ...(orDue ? [{ label: "OR due or late", clear: () => setOrDue(false) }] : []),
  ];
  const orCount = rows.filter((r) => r.or.state === "overdue" || r.or.state === "soon").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="View" className="inline-flex rounded-lg border p-0.5 lg:rounded-full lg:border-0 lg:bg-secondary">
          <button type="button" role="tab" aria-selected={view === "list"} onClick={() => setView("list")} className={segment(view === "list")}><Rows3 className="size-4" aria-hidden />List</button>
          <button type="button" role="tab" aria-selected={view === "table"} onClick={openTable} className={segment(view === "table")}><Table2 className="size-4" aria-hidden />Table</button>
        </div>
        {view === "list" && (
          <div className="flex min-w-0 items-center gap-2 max-lg:order-last max-lg:basis-full lg:flex-1">
            <div className="relative min-w-0 flex-1 sm:max-w-sm"><Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Plate, car, owner, buyer" aria-label="Search cars" className="pl-8" /></div>
            <Button type="button" variant={filtersOpen ? "secondary" : "outline"} aria-expanded={filtersOpen} aria-controls="more-filters" onClick={() => setFiltersOpen((o) => !o)}>
              <SlidersHorizontal /> Filters{active.length > 0 && <span className="ml-0.5 rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{active.length}</span>}
            </Button>
          </div>
        )}
        {canAct && <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={pending} onClick={() => start(async () => { const r = await refreshFoldersAction(); if (r.ok) toast.success(r.message); else toast.error(r.message); router.refresh(); })}>{pending ? <Loader2 className="animate-spin" /> : <FolderSync />} Refresh from Drive</Button>}
      </div>
      {openDecisions > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
          <p className="min-w-0 flex-1">{openDecisions} {openDecisions === 1 ? "thing from the old Google Sheet still needs" : "things from the old Google Sheet still need"} a decision.</p>
          <Button size="sm" variant="outline" nativeButton={false} render={<Link href="/data-check?tab=move" />}>Open the data check</Button>
        </div>
      )}

      {view === "table" ? (grid === undefined ? <p className="rounded-lg bg-muted p-4 text-sm text-muted-foreground" role="status">Opening the table…</p> : grid === null ? <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100" role="alert">The table could not be read. Try again in a moment.</p> : <DocsGrid initial={grid} role={role} />) : (
        <>
          <div role="tablist" aria-label="Stage" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            {CHIPS.map((c) => (
              <button key={c.key} type="button" role="tab" aria-selected={chip === c.key} onClick={() => setChip(c.key)} className={cn("shrink-0 rounded-full border px-3 py-1 text-sm", chip === c.key ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>{c.label} <span className="opacity-70">{count(c.key)}</span></button>
            ))}
          </div>
          {filtersOpen && (
            <div id="more-filters" className="grid gap-3 rounded-xl p-4 ring-1 ring-foreground/10 sm:grid-cols-2 lg:grid-cols-4">
              <label className="space-y-1 text-sm"><span className="text-muted-foreground">Arrived in</span>
                <NativeSelect value={year} onChange={(e) => setYear(e.target.value)} aria-label="Year it arrived">
                  <option value="all">Any year ({rows.length})</option>
                  {years.map((y) => <option key={y} value={y}>{y} ({rows.filter((r) => r.year === y).length})</option>)}
                  {rows.some((r) => !r.year) && <option value="none">No arrival date ({rows.filter((r) => !r.year).length})</option>}
                </NativeSelect></label>
              <label className="space-y-1 text-sm"><span className="text-muted-foreground">Drive folder</span>
                <NativeSelect value={folder} onChange={(e) => setFolder(e.target.value as FolderFilter)} aria-label="Drive folder">
                  {FOLDER_FILTERS.map((f) => <option key={f.key} value={f.key}>{f.label} ({inFolder(f.key)})</option>)}
                </NativeSelect></label>
              {money && <label className="space-y-1 text-sm"><span className="text-muted-foreground">Payment</span>
                <NativeSelect value={pay} onChange={(e) => setPay(e.target.value as "all" | PaymentStatus)} aria-label="Payment">
                  <option value="all">Any payment</option>
                  {PAYMENT_STATUSES.map((k) => <option key={k} value={k}>{PAYMENT_LABEL[k]} ({rows.filter((r) => r.payment === k).length})</option>)}
                </NativeSelect></label>}
              <div className="flex flex-col gap-2 text-sm sm:col-span-full sm:flex-row sm:gap-5">
                <label className="flex items-center gap-2"><input type="checkbox" checked={attention} onChange={(e) => setAttention(e.target.checked)} /> Needs attention</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={orDue} onChange={(e) => setOrDue(e.target.checked)} /> OR due or late ({orCount})</label>
              </div>
            </div>
          )}
          {(active.length > 0 || chip !== "all" || q) && <div className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
            <span>{shown.length} of {rows.length} cars</span>
            {active.map((f) => (
              <button key={f.label} type="button" onClick={f.clear} className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs text-foreground hover:bg-muted/70" aria-label={`Remove the filter ${f.label}`}>{f.label}<X className="size-3" aria-hidden /></button>
            ))}
            <button type="button" className="text-xs underline underline-offset-2" onClick={() => { setChip("all"); setQ(""); setAttention(false); setFolder("all"); setOrDue(false); setPay("all"); setYear("all"); }}>Clear all</button>
          </div>}
          {shown.length === 0 ? (
            <EmptyState icon={FolderSync} title="Nothing here" description="Try another stage or another search." />
          ) : (
            <>
            <ul ref={listTop} className="scroll-mt-20 divide-y rounded-xl ring-1 ring-foreground/10">
              {shown.slice(first, last + 1).map((r) => (
                <li key={r.plate}>
                  <Link href={`/documents/${r.plate}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-muted/50 sm:grid-cols-[7rem_minmax(0,1fr)_9rem_11rem_5rem] lg:grid-cols-[2.75rem_6rem_minmax(0,1fr)_9rem_6.5rem] xl:grid-cols-[2.75rem_6rem_minmax(0,1fr)_7rem_9rem_6.5rem]">
                    <CarOutline body={r.body} className="w-11 max-lg:hidden" />
                    <b className="font-mono text-sm font-medium">{r.plateDisplay}</b>
                    <span className="order-last col-span-2 min-w-0 sm:order-none sm:col-span-1"><span className="block truncate text-sm lg:font-medium">{r.car}</span><span className="block truncate text-xs text-muted-foreground">{r.buyer ? `Buyer ${r.buyer} · ` : ""}{money && r.payment ? `${PAYMENT_LABEL[r.payment as PaymentStatus]} · ` : ""}{r.papers ? <span className="sm:hidden">{r.papers.have}/{r.papers.need} papers{r.flagged || r.decisions > 0 ? " ⚠ " : " · "}</span> : null}{r.files} {r.files === 1 ? "photo" : "photos"}{r.location === "sold" ? " · folder in Sold" : ""}{r.or.state === "overdue" || r.or.state === "soon" ? <span className={r.or.state === "overdue" ? "font-medium text-red-700 dark:text-red-400" : "font-medium text-amber-700 dark:text-amber-400"}> · {orLabel(r.or)}</span> : null}</span></span>
                    <span className="hidden truncate text-sm text-muted-foreground sm:block lg:hidden xl:block">{r.caseLabel}</span>
                    <span><Pill tone={STAGES[r.stage].tone}>{STAGES[r.stage].label}</Pill></span>
                    <span className="hidden items-center justify-end gap-1.5 text-sm tabular-nums sm:flex">{(r.flagged || r.decisions > 0) && <TriangleAlert className="size-4 text-amber-600" aria-label="Needs attention" />}{r.papers ? <>{r.papers.have}/{r.papers.need}<span className="text-muted-foreground max-lg:hidden">papers</span></> : "—"}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {pages > 1 && (
              <nav aria-label="Pages" className="flex items-center justify-between gap-3 text-sm">
                <Button type="button" variant="outline" disabled={page === 1} onClick={() => go(page - 1)}><ChevronLeft /> Previous</Button>
                <span className="text-muted-foreground tabular-nums" aria-live="polite">{first + 1} to {Math.min(last + 1, shown.length)} of {shown.length}</span>
                <Button type="button" variant="outline" disabled={page === pages} onClick={() => go(page + 1)}>Next <ChevronRight /></Button>
              </nav>
            )}
            </>
          )}
        </>
      )}
    </div>
  );
}
