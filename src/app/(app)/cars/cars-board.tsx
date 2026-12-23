"use client";

import { typedNumber } from "@/lib/rules/commas";
import { useCallback, useMemo, useState } from "react";
import {
  LayoutGrid,
  Rows3,
  Search,
  Sheet,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Pill, type Tone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  AVAILABILITY_LABEL,
  EMPTY_FILTER,
  filterCars,
  sortCars,
  summarize,
  type Availability,
  type CarFilter,
  type CarRow,
  type SortKey,
} from "@/lib/cars/model";
import { editsCars, isRole, type Role } from "@/lib/roles";
import { sheetSections } from "@/lib/cars/sheet-view";
import { useDesktop } from "@/lib/use-desktop";
import { CarArt } from "./car-art";
import { CarRecord, peso } from "./car-record";
import { CarsCards, CarsTable } from "./cars-table";
import { CarsSheet } from "./cars-sheet";

const TONE: Record<Availability, Tone> = {
  available: "emerald",
  asis: "amber",
  reserved: "blue",
  sold: "zinc",
  repair: "red",
  notforsale: "zinc",
};
/** Each status in its color: its dot, and on a phone the tile behind the car and its word. */
const LOOK: Record<Availability, { dot: string; tile: string; ink: string }> = {
  available: { dot: "bg-green-500", tile: "bg-green-200 dark:bg-green-900", ink: "text-green-800 dark:text-green-300" },
  asis: { dot: "bg-amber-400", tile: "bg-amber-200 dark:bg-amber-900", ink: "text-amber-800 dark:text-amber-300" },
  reserved: { dot: "bg-blue-500", tile: "bg-blue-200 dark:bg-blue-900", ink: "text-blue-800 dark:text-blue-300" },
  repair: { dot: "bg-red-500", tile: "bg-red-200 dark:bg-red-900", ink: "text-red-800 dark:text-red-300" },
  sold: { dot: "bg-zinc-500", tile: "bg-zinc-200 dark:bg-zinc-700", ink: "text-zinc-700 dark:text-zinc-300" },
  notforsale: { dot: "bg-zinc-400", tile: "bg-zinc-200 dark:bg-zinc-700", ink: "text-zinc-700 dark:text-zinc-300" },
};
/** The filter chips of a phone: easy to tap, white on the gray page. */
const CHIP = "max-lg:inline-flex max-lg:h-10 max-lg:shrink-0 max-lg:items-center max-lg:gap-1.5 max-lg:border-transparent max-lg:px-3.5";
/** ...and of a computer: words with their dot, the chosen one on gray. */
const QUIET = "lg:inline-flex lg:h-8 lg:items-center lg:gap-2 lg:px-3 lg:font-medium";
const chipOn = (on: boolean) => (on ? "max-lg:bg-foreground max-lg:text-background lg:bg-secondary lg:font-semibold" : "max-lg:bg-card lg:hover:bg-muted");
/** A pick list of the computer's second row: no box around it. */
const PICK = "lg:w-auto lg:rounded-full lg:border-transparent lg:bg-transparent lg:font-medium lg:hover:bg-muted lg:dark:bg-transparent";
const unique = (cars: CarRow[], pick: (c: CarRow) => string) =>
  [...new Set(cars.map(pick).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );
const title = (c: CarRow) =>
  [c.year, c.brand, c.make].filter(Boolean).join(" ");

export function CarsBoard({
  cars,
  role,
  canEdit,
  canEditRemarks = false,
  canEditDetails,
  canOpenDocs,
  canSell = false,
  docs,
  children,
}: {
  cars: CarRow[];
  role: Role;
  canEdit: boolean;
  canEditRemarks?: boolean;
  canEditDetails: boolean;
  canOpenDocs: boolean;
  /** may make receipts: a car's side panel shows Sell this car */
  canSell?: boolean;
  /** what needs a person, above the list */
  children?: React.ReactNode;
  docs: Record<
    string,
    { label: string; tone: Tone; case: string | null }
  >;
}) {
  const [f, setF] = useState<CarFilter>(EMPTY_FILTER);
  const [sort, setSort] = useState<SortKey>("newest");
  const [view, setView] = useState<"sheet" | "cards" | "table">("sheet"); // the sheet first (the owner, 22 Dec 2026); the list and the cards are one click away
  const [more, setMore] = useState(false);
  // the open car: at the side of the list on a computer, in a window on a phone and from the full-screen sheet
  const [opened, setOpened] = useState<{ plate: string; window: boolean } | null>(null);
  const desktop = useDesktop();
  const setOpen = useCallback((c: CarRow, window = false) => setOpened({ plate: c.plate, window }), []);
  const open = opened ? cars.find((c) => c.plate === opened.plate) ?? null : null; // found again each time, so a save shows at once
  const locations = useMemo(
    () => unique(cars, (c) => c.location),
    [cars],
  );
  // the spellings already in use, offered while typing so every car is written the same way
  const suggestions = useMemo(
    () => ({
      make: unique(cars, (c) => c.record?.make ?? ""),
      model_variant: unique(
        cars,
        (c) => c.record?.model_variant ?? "",
      ),
      color: unique(cars, (c) => c.record?.color ?? ""),
    }),
    [cars],
  );
  const set = (patch: Partial<CarFilter>) =>
    setF((x) => ({ ...x, ...patch }));

  const summary = useMemo(() => summarize(cars), [cars]);
  const shown = useMemo(
    () => sortCars(filterCars(cars, f), sort),
    [cars, f, sort],
  );
  // on the sheet the search finds a car and moves to it: the other cars stay around it
  const searching = view === "sheet" && f.q.trim() !== "";
  const onSheet = useMemo(() => {
    const around = filterCars(cars, { ...f, q: "" }), has = new Set(around.map((c) => c.plate));
    return f.q.trim() ? [...around, ...filterCars(cars, f).filter((c) => !has.has(c.plate))] : around; // a sold car shows when it is searched
  }, [cars, f]);
  const found = useMemo(() => {
    if (!f.q.trim()) return [];
    const hit = new Set(filterCars(cars, f).map((c) => c.plate));
    return sheetSections(onSheet).flatMap((s) => s.cars).map((c) => c.plate).filter((p) => hit.has(p));
  }, [cars, f, onSheet]);
  const [nth, setNth] = useState({ q: "", i: 0 }); // which of the found cars is shown
  const at = found.length && nth.q === f.q ? nth.i % found.length : 0;
  const next = () => setNth({ q: f.q, i: at + 1 });
  const brands = useMemo(() => unique(cars, (c) => c.brand), [cars]);
  const bodies = useMemo(
    () => unique(cars, (c) => c.bodyType),
    [cars],
  );
  const fuels = useMemo(() => unique(cars, (c) => c.fuel), [cars]);
  // the target price: Sales and the Admins only (the server also leaves it out for Buying, Documentation and Online Marketing)
  const showTarget =
    isRole(role) &&
    editsCars(role) &&
    cars.some((c) => c.target !== null);
  const active =
    f.q ||
    f.availability.length ||
    f.brands.length ||
    f.bodyTypes.length ||
    f.fuels.length ||
    f.priceMin !== null ||
    f.priceMax !== null ||
    f.yearMin !== null ||
    f.yearMax !== null ||
    f.sellableOnly ||
    f.repairOnly ||
    f.spareKey ||
    f.arrivedFrom ||
    f.arrivedTo;

  const toggle = <
    K extends "availability" | "brands" | "bodyTypes" | "fuels",
  >(
    k: K,
    v: CarFilter[K][number],
  ) =>
    set({
      [k]: (f[k] as string[]).includes(v as string)
        ? (f[k] as string[]).filter((x) => x !== v)
        : [...(f[k] as string[]), v],
    } as Partial<CarFilter>);
  const num = (v: string) =>
    v.trim() === "" || !/^\d+$/.test(v.trim())
      ? null
      : Number(v.trim());

  const extra = more ? "" : "hidden"; // the sort and the arrival dates are under Filters (a computer's table also sorts by its headings)
  const viewTab = (on: boolean) => `h-10 w-auto gap-1.5 rounded-full max-lg:flex-1 lg:h-8 lg:w-auto lg:px-4 lg:[&_svg]:hidden ${on ? "bg-card shadow-sm dark:bg-zinc-500" : ""}`;
  const only = (a: Availability) =>
    set({
      availability:
        f.availability.length === 1 && f.availability[0] === a
          ? []
          : [a],
      sellableOnly: false,
      repairOnly: false,
    });

  return (
    <div className="max-lg:space-y-5 lg:flex lg:h-svh lg:flex-col print:h-auto">
      {children && <div className="empty:hidden max-lg:space-y-5 lg:order-2 lg:flex lg:flex-wrap lg:gap-2 lg:px-6 lg:pb-3">{children}</div>}
      {/* on a computer the parts of this block are two rows: the title, the search and the views; then the statuses and the pick lists */}
      <div className="space-y-3 rounded-xl ring-foreground/10 max-lg:bg-transparent lg:order-1 lg:flex lg:flex-wrap lg:items-center lg:gap-x-2 lg:gap-y-3 lg:space-y-0 lg:px-6 lg:pt-5 lg:pb-3">
        <h1 className="order-1 text-2xl leading-8 font-bold tracking-tight max-lg:hidden">Car Inventory</h1>
        <div className="flex flex-wrap items-center gap-2 lg:contents">
          <div className="relative min-w-52 max-lg:flex-1 max-lg:basis-full lg:order-2 lg:ml-auto lg:w-36 xl:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 max-lg:left-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              aria-label="Search cars"
              value={f.q}
              onChange={(e) => set({ q: e.target.value })}
              onKeyDown={(e) => { if (e.key === "Enter" && view === "sheet") next(); }}
              placeholder="Search plate, brand, model, color…"
              className="pl-9 lg:h-9 lg:rounded-full max-lg:h-11 max-lg:rounded-full max-lg:border-transparent max-lg:bg-card max-lg:pl-10"
            />
          </div>
          {view !== "sheet" && <div className={`shrink-0 max-lg:order-2 max-lg:w-full lg:order-8 ${extra}`}>
            <NativeSelect
              aria-label="Sort"
              className="w-full max-lg:bg-card"
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
            >
              <option value="newest">Newest arrival</option>
              <option value="oldest">Longest in stock</option>
              <option value="priceLow">Price: low to high</option>
              <option value="priceHigh">Price: high to low</option>
              <option value="yearNew">Year: newest</option>
              <option value="brand">Brand A to Z</option>
              <option value="days">Days in stock</option>
            </NativeSelect>
          </div>}
          <label className={`flex items-center gap-1.5 text-sm text-muted-foreground max-lg:order-2 max-lg:min-w-0 max-lg:flex-1 max-lg:basis-0 max-lg:flex-col max-lg:items-start lg:order-8 ${extra}`}>
            Arrived
            <Input
              type="date"
              aria-label="Arrived from"
              className="w-40 max-lg:w-full max-lg:bg-card"
              value={f.arrivedFrom}
              onChange={(e) => set({ arrivedFrom: e.target.value })}
            />
          </label>
          <label className={`flex items-center gap-1.5 text-sm text-muted-foreground max-lg:order-2 max-lg:min-w-0 max-lg:flex-1 max-lg:basis-0 max-lg:flex-col max-lg:items-start lg:order-8 ${extra}`}>
            to
            <Input
              type="date"
              aria-label="Arrived to"
              className="w-40 max-lg:w-full max-lg:bg-card"
              value={f.arrivedTo}
              onChange={(e) => set({ arrivedTo: e.target.value })}
            />
          </label>
          <Button
            type="button"
            variant={more ? "secondary" : "outline"}
            onClick={() => setMore((m) => !m)}
            aria-expanded={more}
            className="max-lg:order-1 max-lg:h-11 max-lg:rounded-full max-lg:border-transparent max-lg:px-4 lg:order-7"
          >
            <SlidersHorizontal /> Filters
          </Button>
          {more && <div className="order-7 -mt-3 h-0 basis-full max-lg:hidden" aria-hidden />}
          <div
            className="flex rounded-full bg-secondary p-0.5 max-lg:flex-1 lg:order-3 lg:ml-2"
            role="group"
            aria-label="View"
          >
            <Button
              type="button"
              size="icon"
              variant={view === "sheet" ? "secondary" : "ghost"}
              className={viewTab(view === "sheet")}
              aria-label="Sheet"
              aria-pressed={view === "sheet"}
              onClick={() => setView("sheet")}
            >
              <Sheet /><span>Sheet</span>
            </Button>
            <Button
              type="button"
              size="icon"
              variant={view === "cards" ? "secondary" : "ghost"}
              className={viewTab(view === "cards")}
              aria-label="Cards"
              aria-pressed={view === "cards"}
              onClick={() => setView("cards")}
            >
              <LayoutGrid /><span>Cards</span>
            </Button>
            <Button
              type="button"
              size="icon"
              variant={view === "table" ? "secondary" : "ghost"}
              className={viewTab(view === "table")}
              aria-label="Table"
              aria-pressed={view === "table"}
              onClick={() => setView("table")}
            >
              <Rows3 /><span>Table</span>
            </Button>
          </div>
        </div>

        <div className="order-4 h-0 basis-full max-lg:hidden" aria-hidden />
        <div
          className="flex flex-wrap gap-1.5 lg:order-5 lg:-ml-3 lg:flex-1 lg:gap-1 max-lg:-mx-4 max-lg:[scrollbar-width:none] max-lg:flex-nowrap max-lg:overflow-x-auto max-lg:px-4"
          role="group"
          aria-label="Status"
        >
          <button
            type="button"
            aria-pressed={!f.sellableOnly && !f.availability.length}
            onClick={() => set({ sellableOnly: false, availability: [] })}
            className={`hidden rounded-full text-sm ${QUIET} ${chipOn(!f.sellableOnly && !f.availability.length)}`}
          >
            All <span className="font-normal text-muted-foreground tabular-nums">{summary.total}</span>
          </button>
          <button
            type="button"
            aria-pressed={f.sellableOnly}
            onClick={() => set({ sellableOnly: !f.sellableOnly, availability: [] })}
            className={`rounded-full text-sm ${CHIP} ${QUIET} ${chipOn(f.sellableOnly)}`}
          >
            Can be sold <span className="max-lg:opacity-70 lg:font-normal lg:text-muted-foreground">{summary.sellable}</span>
          </button>
          {(Object.keys(AVAILABILITY_LABEL) as Availability[])
            .filter(
              (a) =>
                summary.total === 0 ||
                cars.some((c) => c.availability === a),
            )
            .map((a) => (
              <button
                key={a}
                type="button"
                aria-pressed={f.availability.includes(a)}
                onClick={() => (desktop ? only(a) : toggle("availability", a))}
                className={`rounded-full max-lg:border text-sm ${CHIP} ${QUIET} ${chipOn(f.availability.includes(a))}`}
              >
                <span className={`size-2.5 rounded-full lg:size-2 ${LOOK[a].dot}`} aria-hidden />
                {AVAILABILITY_LABEL[a]}{" "}
                <span className="text-muted-foreground max-lg:text-inherit max-lg:opacity-70 lg:font-normal">
                  {cars.filter((c) => c.availability === a).length}
                </span>
              </button>
            ))}
        </div>

        {view !== "sheet" && (
          <div className="order-6 hidden min-[85rem]:block">
            <NativeSelect aria-label="Body type" className={PICK} value={f.bodyTypes.length === 1 ? f.bodyTypes[0] : ""} onChange={(e) => set({ bodyTypes: e.target.value ? [e.target.value] : [] })}>
              <option value="">{f.bodyTypes.length > 1 ? `${f.bodyTypes.length} body types` : "All body types"}</option>
              {bodies.map((b) => <option key={b}>{b}</option>)}
            </NativeSelect>
          </div>
        )}

        {more && (
          <div className="grid gap-4 lg:order-9 lg:basis-full lg:rounded-2xl lg:bg-muted lg:p-4 max-lg:rounded-xl max-lg:bg-card max-lg:p-4 sm:grid-cols-2 lg:grid-cols-4">
            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">Brand</legend>
              <div className="flex max-h-40 flex-wrap gap-1.5 overflow-auto">
                {brands.map((b) => (
                  <button
                    key={b}
                    type="button"
                    aria-pressed={f.brands.includes(b)}
                    onClick={() => toggle("brands", b)}
                    className={`rounded-full border px-2.5 py-0.5 text-xs max-lg:px-3.5 max-lg:py-2 max-lg:text-sm ${f.brands.includes(b) ? "border-primary bg-primary/10 font-medium" : "hover:bg-muted"}`}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">
                Body type
              </legend>
              <div className="flex flex-wrap gap-1.5">
                {bodies.map((b) => (
                  <button
                    key={b}
                    type="button"
                    aria-pressed={f.bodyTypes.includes(b)}
                    onClick={() => toggle("bodyTypes", b)}
                    className={`rounded-full border px-2.5 py-0.5 text-xs max-lg:px-3.5 max-lg:py-2 max-lg:text-sm ${f.bodyTypes.includes(b) ? "border-primary bg-primary/10 font-medium" : "hover:bg-muted"}`}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">Fuel</legend>
              <div className="flex flex-wrap gap-1.5">
                {fuels.map((b) => (
                  <button
                    key={b}
                    type="button"
                    aria-pressed={f.fuels.includes(b)}
                    onClick={() => toggle("fuels", b)}
                    className={`rounded-full border px-2.5 py-0.5 text-xs max-lg:px-3.5 max-lg:py-2 max-lg:text-sm ${f.fuels.includes(b) ? "border-primary bg-primary/10 font-medium" : "hover:bg-muted"}`}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="space-y-2 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  Price from
                  <Input
                    inputMode="numeric"
                    placeholder="0"
                    value={f.priceMin?.toLocaleString("en-US") ?? ""}
                    onChange={(e) =>
                      set({ priceMin: num(typedNumber(e.target, { decimals: 0 }).replace(/,/g, "")) })
                    }
                  />
                </label>
                <label className="space-y-1">
                  to
                  <Input
                    inputMode="numeric"
                    placeholder="any"
                    value={f.priceMax?.toLocaleString("en-US") ?? ""}
                    onChange={(e) =>
                      set({ priceMax: num(typedNumber(e.target, { decimals: 0 }).replace(/,/g, "")) })
                    }
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  Year from
                  <Input
                    inputMode="numeric"
                    placeholder="2015"
                    value={f.yearMin ?? ""}
                    onChange={(e) =>
                      set({ yearMin: num(e.target.value) })
                    }
                  />
                </label>
                <label className="space-y-1">
                  to
                  <Input
                    inputMode="numeric"
                    placeholder="2026"
                    value={f.yearMax ?? ""}
                    onChange={(e) =>
                      set({ yearMax: num(e.target.value) })
                    }
                  />
                </label>
              </div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={f.spareKey}
                  onChange={(e) =>
                    set({ spareKey: e.target.checked })
                  }
                />{" "}
                With spare key only
              </label>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground lg:order-1 lg:pt-1.5 lg:pl-1">
          <span>
            {searching ? "Found" : "Showing"} <b className="font-bold text-foreground lg:font-semibold">{shown.length}</b>{" "}
            of {cars.length} cars
            {summary.avgDays !== null && <span className="lg:max-[85rem]:hidden" title={summary.oldest !== null ? `The oldest: ${summary.oldest} days` : undefined}> · {summary.avgDays} days on average</span>}
          </span>
          {active ? (
            <button
              type="button"
              className="inline-flex items-center gap-1 underline underline-offset-2"
              onClick={() => {
                setF(EMPTY_FILTER);
              }}
            >
              <X className="size-3.5" /> Clear filters
            </button>
          ) : null}
        </div>
      </div>

      <div className="lg:order-3 lg:flex lg:min-h-0 lg:flex-1 lg:border-t">
      <div className="lg:@container lg:min-w-0 lg:flex-1 lg:overflow-y-auto">
      {view === "sheet" && onSheet.length > 0 ? (
        <CarsSheet
          cars={onSheet}
          docs={docs}
          showTarget={showTarget}
          q={f.q}
          onSearch={(q) => set({ q })}
          found={found}
          target={found[at] ?? null}
          onNext={next}
          onOpen={setOpen}
          side={desktop}
        />
      ) : shown.length === 0 ? (
        <p className="rounded-xl p-8 text-center text-sm text-muted-foreground ring-foreground/10 max-lg:ring-1">
          No car matches these filters.{" "}
          {active ? "Try clearing one." : ""}
        </p>
      ) : desktop ? (
        view === "cards"
          ? <CarsCards cars={shown} docs={docs} showTarget={showTarget} open={open?.plate ?? null} onOpen={setOpen} />
          : <CarsTable cars={shown} docs={docs} showTarget={showTarget} open={open?.plate ?? null} onOpen={setOpen} sort={sort} onSort={setSort} />
      ) : view === "cards" ? (
        <ul className="overflow-hidden rounded-xl bg-card">
          {shown.map((c) => (
            <li key={c.plate} className="group/car">
              <PhoneRow car={c} docs={docs[c.plate]?.label} showTarget={showTarget} onOpen={() => setOpen(c)} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="overflow-x-auto rounded-xl ring-1 ring-foreground/10">
          <table className="w-full min-w-[64rem] text-sm">
            <thead className="bg-muted/50 text-left text-xs tracking-wide text-muted-foreground uppercase">
              <tr>
                {[
                  "Plate",
                  "Car",
                  "Color",
                  "Price",
                  ...(showTarget ? ["Target"] : []),
                  "Status",
                  "Documents",
                  "Days",
                  "Repair",
                  "Location",
                ].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {shown.map((c) => (
                <tr
                  key={c.plate}
                  className="cursor-pointer hover:bg-muted/40"
                  onClick={() => setOpen(c)}
                >
                  <td className="px-3 py-2 font-mono text-xs">
                    {c.plateDisplay}
                  </td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="text-left font-medium underline-offset-2 hover:underline"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpen(c);
                      }}
                    >
                      {title(c)}
                    </button>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {c.color || "—"}
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {c.listed === false ? (
                      <span className="text-muted-foreground">
                        Off the list
                      </span>
                    ) : (
                      peso(c.price)
                    )}
                    {c.repriced && c.listed !== false && (
                      <span className="ml-1 text-xs text-muted-foreground line-through">
                        {peso(c.originalPrice)}
                      </span>
                    )}
                    {c.agreedPrice && (
                      <span className="block text-xs font-medium text-blue-900 dark:text-blue-200">
                        Agreed {c.agreedPrice}
                      </span>
                    )}
                  </td>
                  {showTarget && (
                    <td className="px-3 py-2 tabular-nums text-muted-foreground">
                      {c.listed === false || c.target === null
                        ? "—"
                        : peso(c.target)}
                    </td>
                  )}
                  <td className="px-3 py-2">
                    <Pill tone={TONE[c.availability]}>
                      {AVAILABILITY_LABEL[c.availability]}
                    </Pill>
                  </td>
                  <td className="px-3 py-2">
                    {docs[c.plate] ? (
                      <Pill tone={docs[c.plate].tone}>
                        {docs[c.plate].label}
                      </Pill>
                    ) : (
                      <span className="text-muted-foreground">
                        Not started
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {c.daysInStock ?? "—"}
                  </td>
                  <td className="px-3 py-2">
                    {c.repairStatus || "—"}
                  </td>
                  <td className="px-3 py-2">{c.location || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      </div>
      {open && (
        <CarRecord
          key={open.plate}
          car={open}
          side={desktop && !opened?.window}
          canSell={canSell}
          onClose={() => setOpened(null)}
          canEditStatus={canEdit}
          canEditRemarks={canEditRemarks}
          canEditDetails={canEditDetails}
          canOpenDocs={canOpenDocs}
          showTarget={showTarget}
          role={role}
          docs={docs[open.plate]}
          locations={locations}
          suggestions={suggestions}
        />
      )}
      </div>
    </div>
  );
}

/** A car in the Cards view of a phone: one short row, found by its color, shape and status. The rest is one tap away. */
function PhoneRow({ car: c, docs, showTarget, onOpen }: { car: CarRow; docs?: string; showTarget: boolean; onOpen: () => void }) {
  const look = LOOK[c.availability];
  const notes = [
    (c.availability === "reserved" || c.availability === "sold") && c.reservedFor.length > 0 && `by ${c.reservedFor.join(", ")}`,
    c.repairStatus,
    c.agreedPrice && `Agreed ${c.agreedPrice}`,
    showTarget && c.target !== null && c.listed !== false && `Target ${peso(c.target)}`,
    docs,
    c.daysInStock !== null && `${c.daysInStock} days`,
  ].filter(Boolean).join(" · ");
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 pl-3 text-left outline-none focus-visible:bg-muted active:bg-muted">
      <span className={`grid h-12 w-15 shrink-0 place-items-center rounded-[0.8rem] ${look.tile}`}><CarArt body={c.bodyType} color={c.color} className="w-12" /></span>
      <span className="min-w-0 flex-1 border-b py-2 pr-3 group-last/car:border-transparent">
        <span className="block truncate font-semibold">{title(c)}</span>
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{[c.plateDisplay, c.color].filter(Boolean).join(" · ")}</span>
          <span className="font-semibold tabular-nums">{c.listed === false ? "Off the list" : peso(c.price)}</span>
        </span>
        <span className="block truncate text-xs text-muted-foreground"><span className={`font-semibold ${look.ink}`}>{AVAILABILITY_LABEL[c.availability]}</span>{notes && ` · ${notes}`}</span>
      </span>
    </button>
  );
}
