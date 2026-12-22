"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Info, Maximize2, Minimize2, Minus, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AVAILABILITY_LABEL, spareKeyState, type Availability, type CarRow } from "@/lib/cars/model";
import { sheetSections } from "@/lib/cars/sheet-view";
import { peso } from "./car-record";

// Everything in the sheet is sized in em, so zooming is only the box's font size: the text stays sharp, and the browser's own scrolling
// (one finger, trackpad, scroll bars) and frozen headings keep working at every zoom.
const BASE = 14, MIN = 0.15, MAX = 2.5;
const clamp = (z: number) => Math.min(MAX, Math.max(MIN, z));

const ROW: Record<Availability, string> = {
  available: "bg-background", asis: "bg-amber-50 dark:bg-amber-950", reserved: "bg-blue-50 dark:bg-blue-950",
  repair: "bg-red-50 dark:bg-red-950", sold: "bg-zinc-100 dark:bg-zinc-800", notforsale: "bg-zinc-100 dark:bg-zinc-800",
};
const STATUS: Record<Availability, string> = {
  available: "bg-emerald-200 text-emerald-950 dark:bg-emerald-800 dark:text-emerald-50", asis: "bg-amber-200 text-amber-950 dark:bg-amber-800 dark:text-amber-50",
  reserved: "bg-blue-200 text-blue-950 dark:bg-blue-800 dark:text-blue-50", repair: "bg-red-200 text-red-950 dark:bg-red-800 dark:text-red-50",
  sold: "bg-zinc-300 text-zinc-950 dark:bg-zinc-600 dark:text-zinc-50", notforsale: "bg-zinc-300 text-zinc-950 dark:bg-zinc-600 dark:text-zinc-50",
};

type Docs = Record<string, { label: string }>;
type Col = { label: string; w: number; cell: (c: CarRow, docs: Docs) => string; right?: boolean; status?: boolean };
const PLATE_W = 10;
const priceOf = (c: CarRow) => (c.listed === false ? "Off the list" : peso(c.price));
const COLS: Col[] = [
  { label: "Year", w: 4, cell: (c) => c.year },
  { label: "Brand", w: 9, cell: (c) => c.brand },
  { label: "Make", w: 17, cell: (c) => c.make },
  { label: "Color", w: 9, cell: (c) => c.color },
  { label: "Price", w: 8, cell: priceOf, right: true },
  { label: "Target", w: 8, cell: (c) => (c.listed === false || c.target === null ? "" : peso(c.target)), right: true },
  { label: "Status", w: 8, cell: (c) => AVAILABILITY_LABEL[c.availability], status: true },
  { label: "Reserved / sold by", w: 18, cell: (c) => (c.availability === "reserved" || c.availability === "sold" ? [c.reservedFor.join(", "), c.reservedOn, c.agreedPrice && `agreed ${c.agreedPrice}`].filter(Boolean).join(" · ") : "") },
  { label: "Mileage", w: 9, cell: (c) => c.mileage, right: true },
  { label: "Trans", w: 5, cell: (c) => c.trans },
  { label: "Fuel", w: 9, cell: (c) => c.fuel },
  { label: "Days", w: 5, cell: (c) => (c.daysInStock === null ? "" : String(c.daysInStock)), right: true },
  { label: "Repair", w: 13, cell: (c) => c.repairStatus },
  { label: "Location", w: 12, cell: (c) => c.location },
  { label: "Spare key", w: 7, cell: (c) => ({ yes: "Yes", no: "No", unknown: "" })[spareKeyState(c.spareKey)] },
  { label: "Documents", w: 14, cell: (c, docs) => docs[c.plate]?.label ?? "Not started" },
];

// rows of one fixed height, not a <table>: a table rounds its rows to whole pixels (the zoom drifts), and only these can skip the rows out of view (a phone keeps up)
const LINE = "flex h-[2.3em]", CELL = "h-full shrink-0 truncate border-r border-b px-[0.5em] leading-[2.2em]";
const Rows = memo(function Rows({ cars, cols, docs, picked, found, onPick, onOpen }: {
  cars: CarRow[]; cols: Col[]; docs: Docs; picked: string | null; found: Set<string>; onPick: (c: CarRow) => void; onOpen: (c: CarRow) => void;
}) {
  return cars.map((c) => (
    <div key={c.plate} role="row" data-plate={c.plate} onClick={() => onPick(c)} className={`${LINE} [content-visibility:auto] ${c.plate === picked ? "bg-yellow-300 dark:bg-yellow-800" : found.has(c.plate) ? "bg-yellow-100 dark:bg-yellow-950" : ROW[c.availability]}`}>
      <div role="rowheader" style={{ width: `${PLATE_W}em` }} className={`${CELL} sticky left-0 z-10 flex items-center justify-between bg-inherit font-mono font-semibold`}>
        {c.plateDisplay}
        <button type="button" aria-label={`Full details of ${c.plateDisplay}`} onClick={(e) => { e.stopPropagation(); onOpen(c); }} className="grid size-[1.9em] shrink-0 place-items-center rounded-full text-primary hover:bg-foreground/10 focus-visible:outline-2">
          <Info className="size-[1.3em]" aria-hidden />
        </button>
      </div>
      {cols.map((k) => { const v = k.cell(c, docs); return <div key={k.label} role="cell" title={v} style={{ width: `${k.w}em` }} className={`${CELL} ${k.right ? "text-right tabular-nums" : ""} ${k.status ? `font-medium ${STATUS[c.availability]}` : ""}`}>{v}</div>; })}
    </div>
  ));
});

/** A mouse's wheel zooms, a trackpad's two fingers move the sheet (they arrive as the same event): a wheel turns in whole notches, straight up or down. */
const isMouseWheel = (e: WheelEvent) => {
  const notch = (e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY ?? 0;
  return e.deltaX === 0 && (e.deltaMode === 1 || (notch !== 0 && notch % 120 === 0) || e.deltaY % 4.000244140625 === 0);
};

/**
 * The cars laid out like PRICELIST, a tab for each body type, to move around like a picture: drag or one finger moves it, a pinch or the mouse wheel zooms.
 * `found`: the plates the search matches, in the sheet's order; `target` is the one to show now.
 */
export function CarsSheet({ cars, docs, showTarget, q, onSearch, found, target, onNext, onOpen, side = false }: {
  cars: CarRow[]; docs: Docs; showTarget: boolean; q: string; onSearch: (q: string) => void; found: string[]; target: string | null; onNext: () => void; /** `full`: from the full-screen sheet */ onOpen: (c: CarRow, full?: boolean) => void; /** a computer: a car clicked opens at the side of the sheet at once */ side?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const zoom = useRef(1);
  const [shownZoom, setShownZoom] = useState(1);
  const [full, setFull] = useState(false);
  const [tab, setTab] = useState<{ name: string; target: string | null } | null>(null);
  const [tapped, setTapped] = useState<{ plate: string; target: string | null } | null>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const dragged = useRef(false);

  const cols = useMemo(() => COLS.filter((c) => showTarget || c.label !== "Target"), [showTarget]);
  const width = PLATE_W + cols.reduce((n, c) => n + c.w, 0);
  const sections = useMemo(() => sheetSections(cars), [cars]);
  const foundSet = useMemo(() => new Set(found), [found]);
  // the search opens the tab its car is on; a tab pressed after that stays
  const open = sections.find((s) => (target && tab?.target !== target ? s.cars.some((c) => c.plate === target) : s.name === tab?.name)) ?? sections[0];
  const picked = tapped && tapped.target === target ? tapped.plate : target; // a new search moves the mark to its car
  const car = open.cars.find((c) => c.plate === picked) ?? null;

  /** Zooms around a point of the screen (the middle when none is given): what is under the fingers or the cursor stays there. */
  const zoomTo = useCallback((next: number, cx?: number, cy?: number) => {
    const b = box.current, to = clamp(next), k = to / zoom.current;
    if (!b || k === 1) return;
    const r = b.getBoundingClientRect(), px = cx === undefined ? b.clientWidth / 2 : cx - r.left, py = cy === undefined ? b.clientHeight / 2 : cy - r.top;
    const x = (b.scrollLeft + px) * k - px, y = (b.scrollTop + py) * k - py;
    zoom.current = to;
    b.style.fontSize = `${BASE * to}px`;
    b.scrollTo(x, y);
    setShownZoom(to);
  }, []);
  const fit = () => { const b = box.current; if (b) { zoomTo((b.clientWidth - 1) / (width * BASE)); b.scrollLeft = 0; } };

  // the search's car comes to the middle, large enough to read
  useEffect(() => {
    const b = box.current, row = target && b?.querySelector(`[data-plate="${CSS.escape(target)}"]`);
    if (!b || !row) return;
    if (zoom.current < 0.7) zoomTo(1);
    b.scrollTo(0, b.scrollTop + row.getBoundingClientRect().top - b.getBoundingClientRect().top - b.clientHeight / 2);
  }, [target, q, full, zoomTo]);

  useEffect(() => {
    const b = box.current;
    if (!b) return;
    let pannedAt = 0, pinch: { dist: number; z: number; x: number; y: number } | null = null, from = 1;
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomTo(zoom.current * Math.exp(-Math.max(-20, Math.min(20, e.deltaY)) * 0.01), e.clientX, e.clientY); return; } // a trackpad's pinch arrives as Ctrl + wheel
      if (isMouseWheel(e) && e.timeStamp - pannedAt > 400) { e.preventDefault(); zoomTo(zoom.current * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY); return; }
      pannedAt = e.timeStamp;
    };
    const two = (t: TouchList) => ({ dist: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY), x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
    const touch = (e: TouchEvent) => { pinch = e.touches.length === 2 ? { ...two(e.touches), z: zoom.current } : null; };
    const pinching = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return;
      if (e.cancelable) e.preventDefault();
      const now = two(e.touches);
      b.scrollBy(pinch.x - now.x, pinch.y - now.y); // two fingers also move the sheet
      zoomTo(pinch.z * (now.dist / pinch.dist), now.x, now.y);
      pinch.x = now.x; pinch.y = now.y;
    };
    // Safari's own pinch: on a Mac it zooms the sheet, on an iPhone the touches above already do
    const gesture = (e: Event) => { e.preventDefault(); from = zoom.current; };
    const gesturing = (e: Event) => { e.preventDefault(); const g = e as Event & { scale: number; clientX: number; clientY: number }; if (!pinch) zoomTo(from * g.scale, g.clientX, g.clientY); };
    const on: [string, (e: never) => void][] = [["wheel", wheel], ["touchstart", touch], ["touchmove", pinching], ["touchend", touch], ["touchcancel", touch], ["gesturestart", gesture], ["gesturechange", gesturing]];
    for (const [k, h] of on) b.addEventListener(k, h as EventListener, { passive: false });
    return () => { for (const [k, h] of on) b.removeEventListener(k, h as EventListener); };
  }, [zoomTo]);

  useEffect(() => {
    if (!full) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector('[role="dialog"]')) setFull(false); }; // Escape closes an open car first
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [full]);

  // the mouse drags the sheet; a finger uses the phone's own scrolling
  const down = (e: React.PointerEvent) => {
    dragged.current = false;
    const b = box.current!, r = b.getBoundingClientRect();
    if (e.pointerType !== "mouse" || e.button !== 0 || e.clientX - r.left > b.clientWidth || e.clientY - r.top > b.clientHeight) return; // not its scroll bars
    drag.current = { x: e.clientX, y: e.clientY, left: b.scrollLeft, top: b.scrollTop, moved: false };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current, b = box.current!;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return; // still a click
    if (!d.moved) { d.moved = dragged.current = true; b.setPointerCapture(e.pointerId); }
    b.scrollTo(d.left - (e.clientX - d.x), d.top - (e.clientY - d.y));
  };
  const up = () => { drag.current = null; };
  const openCar = useCallback((c: CarRow) => onOpen(c, full), [onOpen, full]);
  const pick = useCallback((c: CarRow) => { if (dragged.current) return; setTapped({ plate: c.plate, target }); if (side && !full) onOpen(c); }, [target, side, full, onOpen]);

  return (
    <div className={full ? "fixed inset-0 z-45 flex flex-col bg-background pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]" : "flex h-[75svh] min-h-96 flex-col overflow-hidden rounded-xl ring-1 ring-foreground/10 lg:h-full lg:min-h-0 lg:rounded-none lg:ring-0"}>
      <div className="flex flex-wrap items-center gap-1.5 border-b p-2 text-sm">
        {full && (
          <div className="relative min-w-40 flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input aria-label="Find a car on the sheet" value={q} onChange={(e) => onSearch(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") onNext(); }} placeholder="Find a plate or car…" className="pl-9" />
          </div>
        )}
        {q.trim() && <span role="status" className="px-1">{found.length ? `${found.length} found` : "No car found"}</span>}
        {found.length > 1 && <Button type="button" size="sm" variant="outline" onClick={onNext}>Next</Button>}
        <div className="ml-auto flex items-center gap-1.5">
          <Button type="button" size="icon-sm" variant="outline" aria-label="Zoom out" disabled={shownZoom <= MIN} onClick={() => zoomTo(zoom.current / 1.25)}><Minus /></Button>
          <span className="w-11 text-center tabular-nums">{Math.round(shownZoom * 100)}%</span>
          <Button type="button" size="icon-sm" variant="outline" aria-label="Zoom in" disabled={shownZoom >= MAX} onClick={() => zoomTo(zoom.current * 1.25)}><Plus /></Button>
          <Button type="button" size="sm" variant="outline" onClick={fit}>Fit</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setFull(!full)}>{full ? <><Minimize2 /> Close</> : <><Maximize2 /> Full screen</>}</Button>
        </div>
      </div>
      <div role="group" aria-label="Body type" className="flex shrink-0 gap-1 overflow-x-auto border-b px-2">
        {sections.map((s) => {
          const on = s === open, hits = s.cars.filter((c) => foundSet.has(c.plate)).length;
          return (
            <button key={s.name} type="button" aria-pressed={on} onClick={() => { setTab({ name: s.name, target }); if (box.current) box.current.scrollTop = 0; }}
              className={`shrink-0 border-b-2 px-3 py-2.5 text-sm whitespace-nowrap ${on ? "border-primary font-semibold" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
              {s.name} <span className="font-normal text-muted-foreground tabular-nums">{hits ? `${hits} of ${s.cars.length}` : s.cars.length}</span>
            </button>
          );
        })}
      </div>
      <div ref={box} role="region" aria-label={`${open.name} sheet`} tabIndex={0} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        className="isolate min-h-0 flex-1 cursor-grab touch-pan-x touch-pan-y scroll-pt-[2.5em] scroll-pl-[10em] overflow-auto overscroll-contain bg-background select-none active:cursor-grabbing" style={{ fontSize: BASE * shownZoom, lineHeight: 1.3 }}>
        <div role="table" aria-label="Cars" style={{ width: `${width}em` }}>
          <div role="row" className={`${LINE} sticky top-0 z-20 bg-background font-medium text-muted-foreground`}>
            <div role="columnheader" style={{ width: `${PLATE_W}em` }} className={`${CELL} border-b-foreground/40 sticky left-0 z-10 bg-background`}>Plate</div>
            {cols.map((c) => <div key={c.label} role="columnheader" style={{ width: `${c.w}em` }} className={`${CELL} border-b-foreground/40 ${c.right ? "text-right" : ""}`}>{c.label}</div>)}
          </div>
          <Rows cars={open.cars} cols={cols} docs={docs} picked={picked} found={foundSet} onPick={pick} onOpen={openCar} />
        </div>
      </div>
      <div className={`flex min-h-14 items-center gap-3 border-t p-2 text-sm ${full ? "" : "lg:hidden"}`}>
        {car ? (
          <>
            <p className="min-w-0 flex-1"><b>{[car.year, car.brand, car.make].filter(Boolean).join(" ")}</b> <span className="text-muted-foreground">{car.plateDisplay} · {priceOf(car)} · {AVAILABILITY_LABEL[car.availability]}</span></p>
            <Button type="button" size="sm" onClick={() => openCar(car)}><Info /> Full details</Button>
          </>
        ) : <p className="text-muted-foreground">Drag to move, pinch or scroll to zoom. Tap a car for its details.</p>}
      </div>
    </div>
  );
}
