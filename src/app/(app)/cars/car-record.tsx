"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Loader2, Pencil, X } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { findPlate } from "@/components/layout/plate-finder";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { Pill, type Tone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { fullYear } from "@/lib/inventory/year";
import { isMarketingRole, type Role } from "@/lib/roles";
import { AVAILABILITY_LABEL, type Availability, type CarRow } from "@/lib/cars/model";
import { DETAIL_FIELDS, FIELD_BY_KEY, tidyOf, type Checked, type DetailKey } from "@/lib/cars/standards";
import { FIELD_NAME, SECTION_TITLE } from "@/lib/cars/sections";
import { updateCarDetailsAction } from "./actions";
import { CarOutline, paintOf } from "./car-art";
import { EditStock } from "./edit-stock";
import { EditRemarks } from "./edit-remarks";
import { pesoAmount } from "@/lib/rules/money";

/** The colored dot beside a status on a computer. */
export const DOT: Record<Availability, string> = { available: "bg-green-500", asis: "bg-amber-400", reserved: "bg-blue-500", repair: "bg-red-500", sold: "bg-zinc-500", notforsale: "bg-zinc-400" };
export const StatusDot = ({ of: a, className = "" }: { of: Availability; className?: string }) => <span className={`inline-flex items-center gap-2 whitespace-nowrap ${className}`}><span className={`size-2 shrink-0 rounded-full ${DOT[a]}`} aria-hidden />{AVAILABILITY_LABEL[a]}</span>;
const TONE: Record<Availability, Tone> = { available: "emerald", asis: "amber", reserved: "blue", sold: "zinc", repair: "red", notforsale: "zinc" };
export const peso = (n: number | null) => (n === null ? "No price" : pesoAmount(n));
const nice = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "—");
const title = (c: CarRow) => [c.year, c.brand, c.make].filter(Boolean).join(" ");

/** The same order for every car: who it is, what it is like, what is happening with it, where it is, and its papers. */
const GROUPS: { title: string; keys: DetailKey[] }[] = [
  { title: "Who it is", keys: ["year_model", "make", "model_variant", "color"] },
  { title: "What it is like", keys: ["body_type", "trans", "fuel", "mileage", "spare_key"] },
];

const Row = ({ k, v, flag }: { k: string; v: React.ReactNode; flag?: boolean }) => (
  <div className="min-w-0 in-data-panel:flex in-data-panel:items-baseline in-data-panel:justify-between in-data-panel:gap-4 in-data-panel:border-b in-data-panel:py-2 in-data-panel:last:border-0"><dt className="flex items-center gap-1.5 text-xs text-muted-foreground in-data-panel:shrink-0 in-data-panel:text-sm">{k}{flag && <span className="rounded bg-amber-100 px-1 text-[10px] font-medium text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">not standard</span>}</dt><dd className="font-medium break-words in-data-panel:min-w-0 in-data-panel:text-right">{v}</dd></div>
);
const LIST = "grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 in-data-panel:block";
const Section = ({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) => (
  <section className="space-y-3 in-data-panel:rounded-2xl in-data-panel:bg-muted in-data-panel:px-4 in-data-panel:py-3">
    <div className="flex items-center gap-2 border-b pb-1.5 in-data-panel:border-0 in-data-panel:pb-0"><h3 className="flex-1 text-sm font-semibold">{title}</h3>{action}</div>
    {children}
  </section>
);

/**
 * One car, the same way every time: summary on top, then Car details, Status and price, Where it is, and Papers. Reading and editing happen here, in a window
 * about half the screen wide (the whole screen on a phone), or on a computer at the side of the list (`side`), so the list stays in view.
 * The Admins edit the details; whoever changes the price list edits status, price and location.
 */
export function CarRecord({ car, onClose, side = false, canSell = false, canEditStatus, canEditRemarks = false, canEditDetails, canOpenDocs, showTarget, role, docs, locations, suggestions }: {
  car: CarRow; onClose: () => void; /** at the side of the list, not in a window */ side?: boolean; /** may make receipts: the side shows Sell this car */ canSell?: boolean; canEditStatus: boolean; /** the price list sheet is connected: the status is typed into its REMARKS */ canEditRemarks?: boolean; canEditDetails: boolean; canOpenDocs: boolean; showTarget: boolean; role: Role;
  docs: { label: string; tone: Tone } | undefined; locations: string[]; suggestions: Partial<Record<DetailKey, string[]>>;
}) {
  const [mode, setMode] = useState<"view" | "details" | "status">("view");
  const rec = car.record;
  const shown = (k: DetailKey): string => {
    // what the screens show: the price list's own wording first, as everywhere else
    const listed = k === "model_variant" ? car.make : k === "color" ? car.color : k === "mileage" ? car.mileage : k === "fuel" ? car.fuel : null;
    return listed || rec?.[k] || "";
  };
  const odd = (k: DetailKey) => { const v = shown(k); return !!v && !tidyOf(k, v).fits; };
  const oddCount = DETAIL_FIELDS.filter(odd).length;

  const body = (
      <div className="space-y-6 in-data-panel:space-y-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-muted/60 p-3 in-data-panel:hidden">
          <Pill tone={TONE[car.availability]}>{AVAILABILITY_LABEL[car.availability]}</Pill>
          {car.repairStatus && <Pill tone={car.availability === "available" ? "amber" : "red"}>{car.repairStatus}</Pill>}
          {car.toCebu && <Pill tone="purple">Manila unit to Cebu</Pill>}
          <span className="text-lg font-semibold tabular-nums">{peso(car.price)}</span>
          {car.repriced && car.originalPrice && <span className="text-sm text-muted-foreground line-through">{peso(car.originalPrice)}</span>}
          <span className="ml-auto text-sm text-muted-foreground">{car.daysInStock !== null ? `${car.daysInStock} days in stock` : "arrival unknown"}</span>
        </div>

        {mode === "details" && rec ? (
          <Section title={SECTION_TITLE.identity}><EditDetails car={car} suggestions={suggestions} onDone={() => setMode("view")} /></Section>
        ) : (
          <Section title={SECTION_TITLE.identity} action={canEditDetails && rec && mode === "view" ? <Button size="sm" variant="outline" onClick={() => setMode("details")}><Pencil /> Edit details</Button> : undefined}>
            {GROUPS.map((g) => (
              <div key={g.title} className="space-y-2 in-data-panel:mt-0">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase in-data-panel:hidden">{g.title}</p>
                <dl className={LIST}>
                  {g.keys.map((k) => <Row key={k} k={FIELD_BY_KEY.get(k)!.label} v={FIELD_BY_KEY.get(k)!.show(shown(k))} flag={odd(k)} />)}
                </dl>
              </div>
            ))}
            {oddCount > 0 && <p className="text-xs text-amber-900 dark:text-amber-200">{oddCount} {oddCount === 1 ? "detail does" : "details do"} not follow the standard format. {canEditDetails ? <Link href="/cars/tidy" className="underline underline-offset-2">Tidy them up</Link> : "An Admin can tidy it."}</p>}
          </Section>
        )}

        {mode === "status" && car.raw ? (
          <Section title={SECTION_TITLE.status}><EditStock car={car} locations={locations} onClose={() => setMode("view")} /></Section>
        ) : (
          <>
            <Section title={SECTION_TITLE.status} action={canEditStatus && car.raw && mode === "view" ? <Button size="sm" variant="outline" onClick={() => setMode("status")}><Pencil /> Edit status and price</Button> : undefined}>
              <dl className={LIST}>
                <Row k={FIELD_NAME.stock_state} v={AVAILABILITY_LABEL[car.availability]} />
                {car.reservedFor.length > 0 && <Row k={car.availability === "sold" ? "Sold to" : "Reserved by"} v={`${car.reservedFor.join(", ")}${car.reservedOn ? ` · ${car.reservedOn}` : ""}`} />}
                {car.agreedPrice ? <Row k={FIELD_NAME.agreed_price} v={car.agreedPrice} /> : null}
                <Row k={FIELD_NAME.list_price} v={car.listed === false ? "Off the sale list" : peso(car.price)} />
                {car.repriced && <Row k="Original price" v={peso(car.originalPrice)} />}
                {showTarget && !isMarketingRole(role) && <Row k={FIELD_NAME.target_price} v={peso(car.target)} />}
                <Row k={FIELD_NAME.arrival_date} v={nice(car.arrived)} /><Row k="Days in stock" v={car.daysInStock !== null ? String(car.daysInStock) : "—"} />
              </dl>
              {canEditRemarks ? <EditRemarks plate={car.plate} remarks={car.remarks} />
                : car.remarks && <div><p className="text-xs text-muted-foreground">Notes</p><p className="rounded-lg bg-muted p-2.5">{car.remarks}</p></div>}
            </Section>
            <Section title="Where it is">
              <dl className={LIST}>
                <Row k={FIELD_NAME.location} v={car.location || "—"} />
                {car.raw?.tools ? <Row k={FIELD_NAME.tools} v={car.raw.tools} /> : null}
              </dl>
            </Section>
          </>
        )}

        <Section title={SECTION_TITLE.papers}>
          <dl className={LIST}>
            <Row k="Documents" v={docs ? docs.label : "Not started"} />
            {(car.encumbrance || !isMarketingRole(role)) && <Row k={FIELD_NAME.encumbrance} v={car.encumbrance || "None"} />}
            {car.orExp && <Row k={FIELD_NAME.or_expiry} v={nice(car.orExp)} />}
            {car.docsCode && <Row k={FIELD_NAME.papers_with} v={car.docsCode} />}
          </dl>
          {canOpenDocs && !side && <Button variant="outline" nativeButton={false} render={<Link href={`/documents/${car.plate}`} />}>Open the car&apos;s page</Button>}
        </Section>
      </div>
  );
  if (!side) return <ResponsiveDialog open onOpenChange={(o) => { if (!o) onClose(); }} title={title(car)} description={`Plate ${car.plateDisplay}`} size="half">{body}</ResponsiveDialog>;
  return (
    <aside data-panel aria-label="Car details" className="w-84 shrink-0 space-y-4 overflow-y-auto overscroll-contain border-l p-5 text-sm" onKeyDown={(e) => { if (e.key === "Escape" && mode === "view") onClose(); }}>
      <div className="relative grid h-36 place-items-center rounded-2xl bg-muted">
        <CarOutline thin body={rec?.body_type || car.bodyType} className="w-44" />
        <Button type="button" size="icon" variant="secondary" aria-label="Close" onClick={onClose} className="absolute top-2 right-2"><X /></Button>
      </div>
      <div>
        <h2 className="text-lg leading-6 font-semibold">{title(car)}</h2>
        <p className="flex items-center gap-1.5 text-muted-foreground">{car.plateDisplay}{car.color && <><span className="ml-1.5 size-2.5 rounded-full ring-1 ring-foreground/20" style={{ background: paintOf(car.color) }} aria-hidden />{car.color}</>}</p>
        <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-2xl font-bold tracking-tight tabular-nums">{car.listed === false ? "Off the list" : peso(car.price)}</span><StatusDot of={car.availability} className="text-[15px]" />
        </div>
        {(car.repairStatus || car.toCebu || (car.repriced && car.originalPrice)) && (
          <p className="mt-1.5 flex flex-wrap items-center gap-2">
            {car.repriced && car.originalPrice && <span className="text-muted-foreground line-through">{peso(car.originalPrice)}</span>}
            {car.repairStatus && <Pill tone={car.availability === "available" ? "amber" : "red"}>{car.repairStatus}</Pill>}
            {car.toCebu && <Pill tone="purple">Manila unit to Cebu</Pill>}
          </p>
        )}
      </div>
      {(canOpenDocs || canSell) && (
        <div className="grid grid-cols-2 gap-2 *:h-9">
          {canOpenDocs && <Button nativeButton={false} render={<Link href={`/documents/${car.plate}`} />}>Open car</Button>}
          {canOpenDocs && <Button type="button" variant="outline" onClick={() => findPlate(car.plate)}>OR and CR</Button>}
          {canSell && car.sellable && <Button variant="outline" nativeButton={false} className="col-span-2" render={<Link href={`/new?plate=${car.plate}`} />}>Sell this car</Button>}
        </div>
      )}
      {body}
    </aside>
  );
}

/**
 * The details form: the same fields in the same order for every car. A closed list is a pick list; the rest are typed and shown the way they will be saved
 * (CAPITALS, 45,000 KM). A value the standard does not know stays as an extra choice, so nothing is lost by opening the form.
 */
function EditDetails({ car, suggestions, onDone }: { car: CarRow; suggestions: Partial<Record<DetailKey, string[]>>; onDone: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const rec = car.record!;
  const start0 = useMemo(() => Object.fromEntries(DETAIL_FIELDS.map((k) => {
    const listed = k === "model_variant" ? car.make : k === "color" ? car.color : k === "mileage" ? car.mileage : k === "fuel" ? car.fuel : null;
    const value = listed || rec[k] || "";
    return [k, k === "year_model" && value ? fullYear(value) : value]; // the year is typed in full (2016) and kept as two digits
  })) as Record<DetailKey, string>, [car, rec]);
  const [v, setV] = useState<Record<DetailKey, string>>(start0);
  const [serverErrors, setServerErrors] = useState<Partial<Record<DetailKey, string>>>({});
  const checks = useMemo(() => Object.fromEntries(DETAIL_FIELDS.map((k) => [k, FIELD_BY_KEY.get(k)!.check(v[k])])) as Record<DetailKey, Checked>, [v]);
  const bad = DETAIL_FIELDS.filter((k) => !checks[k].ok);
  // a field is saved when its value differs from the car record's, or when the price list keeps its own (older) copy that this save should replace
  const listed = (k: DetailKey) => (k === "model_variant" ? car.make : k === "color" ? car.color : k === "mileage" ? car.mileage : k === "fuel" ? car.fuel : "");
  const changed = DETAIL_FIELDS.filter((k) => { const c = checks[k]; return c.ok && (c.value !== (rec[k]?.trim() || null) || !!listed(k)); });
  const set = (k: DetailKey, value: string) => { setV((x) => ({ ...x, [k]: value })); setServerErrors((e) => ({ ...e, [k]: undefined })); };

  const save = () => start(async () => {
    const patch: Partial<Record<DetailKey, string>> = {};
    for (const k of changed) patch[k] = v[k];
    const r = await updateCarDetailsAction(car.plate, patch);
    if (r.ok) { toast.success(r.message); router.refresh(); onDone(); } else { toast.error(r.error); if (r.fields) setServerErrors(r.fields); }
  });

  const field = (k: DetailKey) => {
    const std = FIELD_BY_KEY.get(k)!, c = checks[k], err = serverErrors[k] ?? (c.ok ? null : c.error), saved = c.ok ? c.value : null;
    const listId = `dl-${k}`;
    return (
      <div key={k} className="space-y-1">
        <Label htmlFor={`d-${k}`}>{std.label}</Label>
        {std.options ? (
          <NativeSelect id={`d-${k}`} value={saved ?? ""} onChange={(e) => set(k, e.target.value)} aria-invalid={!!err}>
            <option value="">(not set)</option>
            {saved && !std.options.includes(saved) && <option value={saved}>{saved}</option>}
            {c.ok === false && v[k] && <option value={v[k]}>{v[k]} (not standard)</option>}
            {std.options.map((o) => <option key={o} value={o}>{k === "spare_key" ? std.show(o) : o}</option>)}
          </NativeSelect>
        ) : (
          <>
            <Input id={`d-${k}`} value={v[k]} onChange={(e) => set(k, e.target.value)} placeholder={std.hint} list={suggestions[k]?.length ? listId : undefined} aria-invalid={!!err} inputMode={k === "mileage" || k === "year_model" ? "numeric" : undefined} />
            {suggestions[k]?.length ? <datalist id={listId}>{suggestions[k]!.map((s) => <option key={s} value={s} />)}</datalist> : null}
          </>
        )}
        {err ? <p className="text-xs text-destructive">{err}</p> : saved && saved !== v[k].trim() ? <p className="text-xs text-muted-foreground">Will be saved as <b className="text-foreground">{std.show(saved)}</b></p> : <p className="text-xs text-muted-foreground">{std.options ? "Pick one." : `Example: ${std.hint}`}</p>}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {GROUPS.map((g) => (
        <fieldset key={g.title} className="space-y-3">
          <legend className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">{g.title}</legend>
          <div className="grid gap-4 sm:grid-cols-2 sm:in-data-panel:grid-cols-1">{g.keys.map(field)}</div>
        </fieldset>
      ))}
      <p className="text-xs text-muted-foreground">What you save here shows on every screen.</p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending || bad.length > 0 || changed.length === 0} onClick={save}>{pending && <Loader2 className="animate-spin" />} Save the details</Button>
        <Button variant="ghost" disabled={pending} onClick={onDone}>Cancel</Button>
        {changed.length > 0 && <span className="self-center text-xs text-muted-foreground">{changed.length} {changed.length === 1 ? "change" : "changes"}</span>}
      </div>
    </div>
  );
}
