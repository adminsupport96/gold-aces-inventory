import { ArrowDown, ArrowUp } from "lucide-react";
import { AVAILABILITY_LABEL, type CarRow, type SortKey } from "@/lib/cars/model";
import { CarOutline } from "./car-art";
import { peso, StatusDot } from "./car-record";

// Car Inventory's Table and Cards on a computer (22 Dec 2026): few columns, the rest at the side when a car is clicked. The columns that do not
// fit beside an open car are left out (container queries), so nothing scrolls sideways.
interface Props { cars: CarRow[]; docs: Record<string, { label: string }>; showTarget: boolean; open: string | null; onOpen: (c: CarRow) => void }
const name = (c: CarRow) => [c.year, c.brand, c.make].filter(Boolean).join(" ");
const price = (c: CarRow) => (c.listed === false ? "Off the list" : peso(c.price));
/** What is going on with the car, under its status: who has it, its repair, the agreed price. */
const news = (c: CarRow) => [(c.availability === "reserved" || c.availability === "sold") && c.reservedFor.length > 0 && `by ${c.reservedFor.join(", ")}`, c.repairStatus !== AVAILABILITY_LABEL[c.availability].toUpperCase() && c.repairStatus, c.agreedPrice && `agreed ${c.agreedPrice}`].filter(Boolean).join(", ");
const body = (c: CarRow) => c.record?.body_type || c.bodyType;
const row = "cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

export function CarsTable({ cars, docs, showTarget, open, onOpen, sort, onSort }: Props & { sort: SortKey; onSort: (s: SortKey) => void }) {
  const head = (label: string, className = "", by?: [SortKey, SortKey?]) => {
    const on = by?.includes(sort), up = sort === "priceLow" || sort === "oldest";
    return (
      <th key={label} aria-sort={on ? (up ? "ascending" : "descending") : undefined} className={`h-9 px-3 font-medium whitespace-nowrap ${className}`}>
        {by ? <button type="button" className="inline-flex items-center gap-1 hover:text-foreground" onClick={() => onSort(sort === by[0] && by[1] ? by[1] : by[0])}>{label}{on && (up ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />)}</button> : label}
      </th>
    );
  };
  return (
    <table className="w-full text-[15px]">
      <thead className="sticky top-0 z-10 bg-background text-left text-[13px] text-muted-foreground shadow-[inset_0_-1px_0_var(--border)]">
        <tr>
          {head("Car", "pl-6")}{head("Plate", "@max-lg:hidden")}{head("Mileage", "text-right @max-3xl:hidden")}{head("Days", "text-right @max-2xl:hidden", ["days"])}{head("Status")}
          {head("Documents", "@max-5xl:hidden")}{head("Location", "@max-6xl:hidden")}{showTarget && head("Target", "text-right @max-5xl:hidden")}{head("Price", "pr-6 text-right", ["priceHigh", "priceLow"])}
        </tr>
      </thead>
      <tbody className="divide-y">
        {cars.map((c) => (
          <tr key={c.plate} tabIndex={0} aria-selected={c.plate === open} onClick={() => onOpen(c)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(c); } }}
            className={`${row} h-14 ${c.plate === open ? "bg-[#fff0c9] dark:bg-[#4a3a0a]" : "hover:bg-muted/60"}`}>
            <td className="py-1.5 pr-3 pl-6"><span className="flex items-center gap-4"><CarOutline body={body(c)} className="w-13 @max-xl:hidden" /><span className="min-w-0"><b className="block leading-5 font-semibold">{name(c)}</b><span className="block text-[13px] leading-4.5 text-muted-foreground"><span className="hidden @max-lg:inline">{c.plateDisplay}, </span>{c.color || "No color"}</span></span></span></td>
            <td className="px-3 whitespace-nowrap @max-lg:hidden">{c.plateDisplay}</td>
            <td className="px-3 text-right whitespace-nowrap tabular-nums @max-3xl:hidden">{c.mileage || "—"}</td>
            <td className="px-3 text-right tabular-nums @max-2xl:hidden">{c.daysInStock ?? "—"}</td>
            <td className="px-3"><StatusDot of={c.availability} />{news(c) && <span className="block pl-4 text-[13px] leading-4.5 text-muted-foreground">{news(c)}</span>}</td>
            <td className="px-3 text-sm text-muted-foreground @max-5xl:hidden">{docs[c.plate]?.label ?? "Not started"}</td>
            <td className="px-3 text-sm text-muted-foreground @max-6xl:hidden">{c.location || "—"}</td>
            {showTarget && <td className="px-3 text-right text-muted-foreground tabular-nums @max-5xl:hidden">{c.listed === false || c.target === null ? "—" : peso(c.target)}</td>}
            <td className="pr-6 pl-3 text-right font-semibold whitespace-nowrap tabular-nums">{price(c)}{c.repriced && c.listed !== false && <span className="block text-[13px] leading-4.5 font-normal text-muted-foreground line-through">{peso(c.originalPrice)}</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function CarsCards({ cars, docs, showTarget, open, onOpen }: Props) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3 p-6">
      {cars.map((c) => (
        <li key={c.plate}>
          <button type="button" aria-pressed={c.plate === open} onClick={() => onOpen(c)} className={`flex h-full w-full flex-col rounded-2xl p-4 text-left text-sm transition-colors ${row} ${c.plate === open ? "bg-[#fff0c9] dark:bg-[#4a3a0a]" : "bg-muted hover:bg-secondary"}`}>
            <CarOutline body={body(c)} className="mx-auto mb-3 w-28" />
            <b className="text-[15px] leading-5 font-semibold">{name(c)}</b>
            <span className="text-muted-foreground">{[c.plateDisplay, c.color].filter(Boolean).join(", ")}</span>
            <span className="mt-auto flex flex-wrap items-baseline justify-between gap-x-3 pt-3"><b className="text-base font-semibold tabular-nums">{price(c)}</b><StatusDot of={c.availability} /></span>
            <span className="mt-1 text-[13px] leading-4.5 text-muted-foreground">{[news(c), showTarget && c.target !== null && c.listed !== false && `target ${peso(c.target)}`, docs[c.plate]?.label, c.daysInStock !== null && `${c.daysInStock} days`].filter(Boolean).join(", ")}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
