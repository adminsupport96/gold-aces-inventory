"use client";
import { useState } from "react";
import { Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OTHER_MAX, REPAIR_GROUPS, searchRepairs, TYPED_MAX, type RepairItem, type RepairTicks } from "@/lib/repairs/checklist";
import { cn } from "@/lib/utils";
import { FoldChevron } from "../[plate]/card-icon";
import { CARD, Title } from "./phone";

const AREA = "min-h-28 w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm";

const Tick = ({ item, ticks, toggle, children }: { item: RepairItem; ticks: RepairTicks; toggle: (k: string) => void; children?: React.ReactNode }) => (
  <label className="flex cursor-pointer items-center gap-2 max-lg:min-h-9"><input type="checkbox" className="size-4 accent-primary" checked={ticks.keys.includes(item.key)} onChange={() => toggle(item.key)} />{children ?? item.label}</label>
);

/** What the car needs fixed, typed (one per row) or ticked from the list, while adding it (21 Dec 2026: both, typing first). Saving the car
 *  sends both to Repairs as one report (see src/lib/repairs/checklist.ts). */
export function RepairsChecklist({ ticks, onChange }: { ticks: RepairTicks; onChange: (t: RepairTicks) => void }) {
  const [mode, setMode] = useState<"type" | "list">("type");
  const [query, setQuery] = useState("");
  const [revealed, setRevealed] = useState<string[]>([]); // search-only items found or ticked: they stay in view
  const toggle = (k: string) => onChange({ ...ticks, keys: ticks.keys.includes(k) ? ticks.keys.filter((x) => x !== k) : [...ticks.keys, k] });
  const listed = ticks.keys.length + Object.values(ticks.other).filter((v) => v.trim()).length;
  const typedRows = (ticks.typed ?? "").split("\n").filter((l) => l.trim()).length;
  const count = listed + typedRows;

  return (
    <details className={cn("group rounded-lg border p-3 text-sm", CARD)}>
      <summary className="cursor-pointer font-medium max-lg:flex max-lg:list-none max-lg:items-center max-lg:gap-3"><Title tint="max-lg:bg-red-600" icon={<Wrench />}>Repairs needed (optional){count ? `: ${count}` : ""}</Title><FoldChevron /></summary>
      <p className="mt-2 text-xs text-muted-foreground">Type or pick what the car needs. It goes to Repairs for approval when you save. Left is the driver&apos;s side.</p>
      <div className="mt-3 inline-flex rounded-lg border p-0.5" role="group" aria-label="How to add the repairs">
        {([["type", "Type them"], ["list", "Pick from a list"]] as const).map(([m, label]) => (
          <Button key={m} type="button" size="sm" variant={mode === m ? "default" : "ghost"} aria-pressed={mode === m} onClick={() => setMode(m)}>{label}</Button>
        ))}
      </div>
      {mode === "type" ? (
        <div className="mt-3 space-y-1.5">
          <textarea id="repairs-typed" className={AREA} rows={5} maxLength={TYPED_MAX} aria-label="Repairs needed, one per row" placeholder={"One repair per row, e.g.\nRepaint front bumper\nChange 4 tires\nAircon not cold"} value={ticks.typed ?? ""} onChange={(e) => onChange({ ...ticks, typed: e.target.value })} />
          <p className="text-xs text-muted-foreground">Each row is one repair.{listed ? ` Also sent: ${listed} picked from the list.` : ""}</p>
        </div>
      ) : (
      <div className="mt-3 space-y-4">
        {typedRows > 0 && <p className="text-xs text-muted-foreground">Also sent: {typedRows} typed {typedRows === 1 ? "repair" : "repairs"}.</p>}
        {REPAIR_GROUPS.map((g) => {
          const found = g.searchable ? searchRepairs(query, g) : [];
          const shown = g.items.filter((i) => !i.section || revealed.includes(i.key) || ticks.keys.includes(i.key));
          const extra = found.filter((i) => !shown.includes(i));
          const rows: (RepairItem | [RepairItem, RepairItem])[] = [];
          for (const i of shown) {
            if (i.key.startsWith("right-") && shown.some((l) => l.key === `left-${i.key.slice(6)}`)) continue;
            const right = i.key.startsWith("left-") ? shown.find((r) => r.key === `right-${i.key.slice(5)}`) : undefined;
            rows.push(right ? [i, right] : i);
          }
          return (
            <fieldset key={g.key} className="space-y-2">
              <legend className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">{g.label}</legend>
              {g.searchable && (
                <div className="max-w-sm space-y-1.5">
                  <Input value={query} placeholder="Search: brake pads, kambyo, battery…" aria-label={`Search ${g.label}`} autoComplete="off" onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      e.preventDefault(); // Enter ticks the top match, it never saves the car
                      const top = found[0];
                      if (top) { if (!ticks.keys.includes(top.key)) toggle(top.key); setRevealed((r) => [...r, top.key]); }
                      else if (query.trim()) onChange({ ...ticks, other: { ...ticks.other, [g.key]: [ticks.other[g.key], query.trim()].filter(Boolean).join(", ").slice(0, OTHER_MAX) } });
                      setQuery("");
                    }} />
                  {extra.length > 0 && (
                    <div className="flex flex-wrap gap-2">{extra.map((i) => (
                      <button key={i.key} type="button" className="rounded-full border px-2.5 py-1 text-xs hover:bg-muted" onClick={() => { toggle(i.key); setRevealed((r) => [...r, i.key]); setQuery(""); }}>+ {i.label}{i.section ? <span className="text-muted-foreground"> · {i.section}</span> : null}</button>
                    ))}</div>
                  )}
                  {query.trim() && !found.length && <p className="text-xs text-muted-foreground">Not in the list: press Enter to put it in Other.</p>}
                </div>
              )}
              <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
                {rows.map((r) => Array.isArray(r) ? (
                  <div key={r[0].key} className="flex items-center gap-4">
                    <span className="min-w-28">{r[0].label.replace(/^Left /, "").replace(/^./, (c) => c.toUpperCase())}</span>
                    <Tick item={r[0]} ticks={ticks} toggle={toggle}>Left</Tick><Tick item={r[1]} ticks={ticks} toggle={toggle}>Right</Tick>
                  </div>
                ) : <Tick key={r.key} item={r} ticks={ticks} toggle={toggle} />)}
              </div>
              <Input value={ticks.other[g.key] ?? ""} maxLength={OTHER_MAX} placeholder="Other (optional)" aria-label={`Other ${g.label}`} className="max-w-sm"
                onChange={(e) => onChange({ ...ticks, other: { ...ticks.other, [g.key]: e.target.value } })} />
            </fieldset>
          );
        })}
      </div>
      )}
    </details>
  );
}
