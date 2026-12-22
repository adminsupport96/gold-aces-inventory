"use client";

import { useMemo, useState } from "react";
import {
  Key,
  LayoutGrid,
  MapPin,
  Rows3,
  Search,
  Sheet,
  SlidersHorizontal,
  Wrench,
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
  spareKeyState,
  summarize,
  type Availability,
  type CarFilter,
  type CarRow,
  type SortKey,
} from "@/lib/cars/model";
import { editsCars, isRole, type Role } from "@/lib/roles";
import { sheetSections } from "@/lib/cars/sheet-view";
import { CarArt } from "./car-art";
import { CarRecord, peso } from "./car-record";
import { CarsSheet } from "./cars-sheet";

const TONE: Record<Availability, Tone> = {
  available: "emerald",
  asis: "amber",
  reserved: "blue",
  sold: "zinc",
  repair: "red",
  notforsale: "zinc",
};
/** Each status in its color on a phone: its dot, the tile behind the car, its word. */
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
const chipOn = (on: boolean) => (on ? "border-primary bg-primary/10 font-medium max-lg:bg-foreground max-lg:text-background" : "hover:bg-muted max-lg:bg-card");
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
  docs,
  fromSheet = false,
}: {
  cars: CarRow[];
  role: Role;
  canEdit: boolean;
  canEditRemarks?: boolean;
  fromSheet?: boolean;
  canEditDetails: boolean;
  canOpenDocs: boolean;
  docs: Record<
    string,
    { label: string; tone: Tone; case: string | null }
  >;
}) {
  const [f, setF] = useState<CarFilter>(EMPTY_FILTER);
  const [sort, setSort] = useState<SortKey>("newest");
  const [view, setView] = useState<"sheet" | "cards" | "table">("sheet"); // the sheet first (the owner, 22 Dec 2026); the list and the cards are one click away
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState<CarRow | null>(null);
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

  const tile = (
    label: string,
    value: number | string,
    sub: string,
    onClick?: () => void,
    on?: boolean,
  ) => (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      aria-pressed={on}
      className={`rounded-xl p-3 text-left ring-1 transition sm:p-4 ${on ? "bg-primary/5 ring-primary" : "ring-foreground/10"} ${onClick ? "hover:bg-muted/50" : ""}`}
    >
      <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">
        {value}
      </p>
      <p className="text-xs text-muted-foreground">{sub}</p>
    </button>
  );
  const extra = more ? "" : "max-lg:hidden"; // on a phone the sort and the arrival dates are under Filters
  const viewTab = (on: boolean) => `max-lg:h-10 max-lg:w-auto max-lg:flex-1 max-lg:gap-1.5 max-lg:rounded-full ${on ? "max-lg:bg-card max-lg:shadow-sm max-lg:dark:bg-zinc-500" : ""}`;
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
    <div className="space-y-5">
      <div className="hidden gap-3 lg:grid lg:grid-cols-4 xl:grid-cols-7">
        {tile(
          "Can be sold",
          summary.sellable,
          "available or sell as is",
          () =>
            set({ sellableOnly: !f.sellableOnly, availability: [] }),
          f.sellableOnly,
        )}
        {tile(
          "Available",
          summary.available,
          "ready to sell",
          () => only("available"),
          f.availability.includes("available") &&
            f.availability.length === 1,
        )}
        {tile(
          "Reserved",
          summary.reserved,
          "someone has it",
          () => only("reserved"),
          f.availability.includes("reserved") &&
            f.availability.length === 1,
        )}
        {tile(
          "For repair",
          summary.repair,
          "not ready",
          () => only("repair"),
          f.availability.includes("repair") &&
            f.availability.length === 1,
        )}
        {tile(
          "Days in stock",
          summary.avgDays ?? "—",
          summary.oldest !== null
            ? `average; oldest ${summary.oldest}`
            : "average",
        )}
      </div>

      <div className="space-y-3 rounded-xl ring-foreground/10 max-lg:bg-transparent lg:p-4 lg:ring-1">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-52 flex-1 max-lg:basis-full">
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
              className="pl-9 max-lg:h-11 max-lg:rounded-full max-lg:border-transparent max-lg:bg-card max-lg:pl-10"
            />
          </div>
          {view !== "sheet" && <div className={`w-48 shrink-0 max-lg:order-2 max-lg:w-full ${extra}`}>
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
          <label className={`flex items-center gap-1.5 text-sm text-muted-foreground max-lg:order-2 max-lg:min-w-0 max-lg:flex-1 max-lg:basis-0 max-lg:flex-col max-lg:items-start ${extra}`}>
            Arrived
            <Input
              type="date"
              aria-label="Arrived from"
              className="w-40 max-lg:w-full max-lg:bg-card"
              value={f.arrivedFrom}
              onChange={(e) => set({ arrivedFrom: e.target.value })}
            />
          </label>
          <label className={`flex items-center gap-1.5 text-sm text-muted-foreground max-lg:order-2 max-lg:min-w-0 max-lg:flex-1 max-lg:basis-0 max-lg:flex-col max-lg:items-start ${extra}`}>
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
            className="max-lg:order-1 max-lg:h-11 max-lg:rounded-full max-lg:border-transparent max-lg:px-4"
          >
            <SlidersHorizontal /> Filters
          </Button>
          <div
            className="flex rounded-lg ring-foreground/10 max-lg:flex-1 max-lg:rounded-full max-lg:bg-secondary max-lg:p-0.5 lg:ring-1"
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
              <Sheet /><span className="lg:hidden">Sheet</span>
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
              <LayoutGrid /><span className="lg:hidden">Cards</span>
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
              <Rows3 /><span className="lg:hidden">Table</span>
            </Button>
          </div>
        </div>

        <div
          className="flex flex-wrap gap-1.5 max-lg:-mx-4 max-lg:[scrollbar-width:none] max-lg:flex-nowrap max-lg:overflow-x-auto max-lg:px-4"
          role="group"
          aria-label="Status"
        >
          <button
            type="button"
            aria-pressed={f.sellableOnly}
            onClick={() => set({ sellableOnly: !f.sellableOnly, availability: [] })}
            className={`rounded-full text-sm lg:hidden ${CHIP} ${chipOn(f.sellableOnly)}`}
          >
            Can be sold <span className="opacity-70">{summary.sellable}</span>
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
                onClick={() => toggle("availability", a)}
                className={`rounded-full border px-3 py-1 text-sm ${CHIP} ${chipOn(f.availability.includes(a))}`}
              >
                <span className={`size-2.5 rounded-full lg:hidden ${LOOK[a].dot}`} aria-hidden />
                {AVAILABILITY_LABEL[a]}{" "}
                <span className="text-muted-foreground max-lg:text-inherit max-lg:opacity-70">
                  {cars.filter((c) => c.availability === a).length}
                </span>
              </button>
            ))}
        </div>

        {more && (
          <div className="grid gap-4 border-t pt-3 max-lg:rounded-xl max-lg:border-0 max-lg:bg-card max-lg:p-4 sm:grid-cols-2 lg:grid-cols-4">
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
                    value={f.priceMin ?? ""}
                    onChange={(e) =>
                      set({ priceMin: num(e.target.value) })
                    }
                  />
                </label>
                <label className="space-y-1">
                  to
                  <Input
                    inputMode="numeric"
                    placeholder="any"
                    value={f.priceMax ?? ""}
                    onChange={(e) =>
                      set({ priceMax: num(e.target.value) })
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

        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span>
            {searching ? "Found" : "Showing"} <b className="text-foreground">{shown.length}</b>{" "}
            of {cars.length} cars
            {summary.avgDays !== null && <span className="lg:hidden"> · {summary.avgDays} days on average</span>}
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
          <span className="ml-auto max-lg:hidden">
            {fromSheet ? (
              "From the price list sheet, read only."
            ) : (
              <>
                Live from the app&apos;s database
                {canEdit
                  ? ". Open a car to change its price or state."
                  : "."}
              </>
            )}
          </span>
        </div>
      </div>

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
        />
      ) : shown.length === 0 ? (
        <p className="rounded-xl p-8 text-center text-sm text-muted-foreground ring-1 ring-foreground/10">
          No car matches these filters.{" "}
          {active ? "Try clearing one." : ""}
        </p>
      ) : view === "cards" ? (
        <ul className="grid gap-3 max-lg:block max-lg:overflow-hidden max-lg:rounded-xl max-lg:bg-card lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {shown.map((c) => (
            <li key={c.plate} className="group/car">
              <PhoneRow car={c} docs={docs[c.plate]?.label} showTarget={showTarget} onOpen={() => setOpen(c)} />
              <button
                type="button"
                onClick={() => setOpen(c)}
                className="hidden h-full w-full flex-col gap-2 lg:flex rounded-xl p-4 text-left ring-1 ring-foreground/10 transition hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-primary"
              >
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{title(c)}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {c.plateDisplay}
                    </p>
                  </div>
                  <Pill tone={TONE[c.availability]}>
                    {AVAILABILITY_LABEL[c.availability]}
                  </Pill>
                </div>
                <p className="text-xs text-muted-foreground">
                  {[c.color, c.mileage, c.trans, c.fuel]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </p>
                <div className="mt-auto flex items-end justify-between gap-2">
                  <div>
                    <p className="text-lg font-semibold tabular-nums">
                      {c.listed === false
                        ? "Off the list"
                        : peso(c.price)}
                    </p>
                    {c.repriced &&
                      c.originalPrice &&
                      c.listed !== false && (
                        <p className="text-xs text-muted-foreground line-through">
                          {peso(c.originalPrice)}
                        </p>
                      )}
                    {showTarget &&
                      c.target !== null &&
                      c.listed !== false && (
                        <p className="text-xs text-muted-foreground">
                          Target {peso(c.target)}
                        </p>
                      )}
                    {c.agreedPrice && (
                      <p className="text-xs font-medium text-blue-900 dark:text-blue-200">
                        Agreed {c.agreedPrice}
                      </p>
                    )}
                  </div>
                  <p className="text-right text-xs text-muted-foreground">
                    {c.daysInStock !== null
                      ? `${c.daysInStock} days`
                      : "arrival unknown"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {(c.availability === "reserved" ||
                    c.availability === "sold") &&
                    c.reservedFor.length > 0 && (
                      <span className="rounded bg-blue-50 px-1.5 py-0.5 text-blue-900 dark:bg-blue-500/10 dark:text-blue-200">
                        by {c.reservedFor.join(", ")}
                        {c.reservedOn ? ` · ${c.reservedOn}` : ""}
                      </span>
                    )}
                  {c.repairStatus && (
                    <span
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 ${c.availability === "available" ? "bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200" : "bg-red-50 text-red-900 dark:bg-red-500/10 dark:text-red-200"}`}
                    >
                      <Wrench className="size-3" aria-hidden />
                      {c.repairStatus}
                    </span>
                  )}
                  {docs[c.plate] && (
                    <Pill tone={docs[c.plate].tone}>
                      {docs[c.plate].label}
                    </Pill>
                  )}
                  {c.location && (
                    <span className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5">
                      <MapPin className="size-3" aria-hidden />
                      {c.location}
                    </span>
                  )}
                  {spareKeyState(c.spareKey) === "yes" && (
                    <span className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5">
                      <Key className="size-3" aria-hidden />
                      spare key
                    </span>
                  )}
                </div>
              </button>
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

      {open && (
        <CarRecord
          key={open.plate}
          car={open}
          onClose={() => setOpen(null)}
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
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 pl-3 text-left outline-none focus-visible:bg-muted active:bg-muted lg:hidden">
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
