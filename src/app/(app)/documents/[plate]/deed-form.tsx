"use client";

import { typedNumber } from "@/lib/rules/commas";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DEED_LABELS, deedLayout, inFigures, inWords, MIN_SIZE, PAGE, parsePrice, roughWidth, type DeedInput, type Width } from "@/lib/deed/layout";

const FORM_URL = "/deed/doas-form.jpg";
const PT_PER_MM = 72 / 25.4;
const ack: Partial<Record<keyof DeedInput, string>> = { vendor_name: "ack_name_1", vendor2_name: "ack_name_1b", vendor2_cei: "ack_cei_1b", vendee_name: "ack_name_2", vendor_cei: "ack_cei_1", vendee_cei: "ack_cei_2" };
/** This device's printer alignment, kept between visits. */
function storedOffset(): { x: string; y: string } {
  try { return { x: localStorage.getItem("doas_offX") ?? "0", y: localStorage.getItem("doas_offY") ?? "0" }; } catch { return { x: "0", y: "0" }; }
}
const fitKey: Partial<Record<keyof DeedInput, string>> = { vendor_cei: "ack_cei_1", vendor2_cei: "ack_cei_1b", vendee_cei: "ack_cei_2" };

/** The deed of absolute sale from Gold Aces to the buyer, on the pre-printed long bond form: filled from the sale, checked by a person, printed as a PDF. */
const NONE: (keyof DeedInput)[] = [];

export function DeedForm({ plate, initial, open = NONE, vendorLegend = "Seller (vendor)", carLegend = "The car, from the CR" }: {
  plate: string; initial: DeedInput; /** blanks left empty on purpose (the place of signing) */ open?: (keyof DeedInput)[]; vendorLegend?: string; carLegend?: string;
}) {
  const shown = (k: keyof DeedInput) => !open.includes(k) && initial[k] !== undefined; // a car with one owner has no co-owner boxes
  const [d, setD] = useState(initial);
  const [verified, setVerified] = useState(false);
  const [width, setWidth] = useState<Width>(() => roughWidth);
  const [offState, setOff] = useState<{ x: string; y: string } | null>(null); // read from the device when the alignment is opened or a file is made
  const off = offState ?? { x: "0", y: "0" };
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  // the real font's widths, so what fits on screen fits on paper; and this device's printer alignment
  useEffect(() => {
    void import("pdf-lib").then(async ({ PDFDocument, StandardFonts }) => {
      const f = await (await PDFDocument.create()).embedFont(StandardFonts.TimesRomanBold);
      setWidth(() => (t: string, s: number) => f.widthOfTextAtSize(t, s));
    }).catch(() => undefined);
  }, []);

  const L = useMemo(() => deedLayout(d, width, open), [d, width, open]);
  const set = (k: keyof DeedInput, v: string) => { setD({ ...d, [k]: v }); setVerified(false); };
  const ready = !L.missing.length && !L.tooLong.length && verified;
  const price = parsePrice(d.price);

  function fitNote(k: keyof DeedInput): { text: string; bad: boolean } {
    // a company prints on the line above, its representative on the seller's own (deedValues)
    const above = !!d.vendor_rep?.trim() && !d.vendor2_name?.trim();
    const at = k === "vendor_rep" ? "vendor_name" : k === "vendor_name" && above ? "vendor2_name" : k;
    const keys = [fitKey[at] ?? at, ...(ack[at] && !fitKey[at] ? [ack[at]!] : [])];
    const msgs: string[] = []; let bad = false;
    for (const key of keys) {
      const f = L.fits[key]; if (!f) continue;
      const where = keys.length > 1 ? (key.startsWith("ack_") ? "Notary section: " : "Body: ") : "";
      if (f.over) { bad = true; msgs.push(`${where}too long even at ${MIN_SIZE} pt. Shorten it (Brgy., St., middle initial).`); }
      else if (f.extended) msgs.push(`${where}runs past the blank at ${f.size.toFixed(1)} pt (allowed in the notary part).`);
      else if (f.shrunk) msgs.push(`${where}fits at ${f.size.toFixed(1)} pt.`);
    }
    return { text: msgs.join(" "), bad };
  }

  async function download(withForm: boolean) {
    setStatus({ ok: true, text: "Preparing the file…" });
    try {
      const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts.TimesRomanBold);
      const page = doc.addPage([PAGE.width, PAGE.height]);
      if (withForm) page.drawImage(await doc.embedJpg(await (await fetch(FORM_URL)).arrayBuffer()), { x: 0, y: 0, width: PAGE.width, height: PAGE.height });
      const o = offState ?? storedOffset();
      const dx = (parseFloat(o.x) || 0) * PT_PER_MM, dy = (parseFloat(o.y) || 0) * PT_PER_MM;
      for (const t of deedLayout(d, (s, z) => font.widthOfTextAtSize(s, z), open).texts)
        page.drawText(t.t, { x: t.x + (withForm ? 0 : dx), y: PAGE.height - t.y - (withForm ? 0 : dy), size: t.size, font, color: withForm ? rgb(0.04, 0.1, 0.54) : rgb(0, 0, 0) });
      doc.setTitle("Deed of Absolute Sale");
      const url = URL.createObjectURL(new Blob([new Uint8Array(await doc.save())], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url; a.download = `DOAS_${plate}_${new Date().toISOString().slice(0, 10)}_${withForm ? "PREVIEW" : "PRINT"}.pdf`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setStatus({ ok: true, text: withForm ? "Preview saved." : "Saved. Print it on the pre-printed form at Actual size / 100%." });
    } catch (e) { setStatus({ ok: false, text: `Could not make the file. ${e instanceof Error ? e.message : ""}` }); }
  }

  const box = (k: keyof DeedInput, hint?: string, mono = false) => {
    const n = fitNote(k);
    return (
      <div className="space-y-1">
        <Label htmlFor={`deed-${k}`}>{DEED_LABELS[k]}{hint && <span className="font-normal text-muted-foreground"> · {hint}</span>}</Label>
        <Input id={`deed-${k}`} value={d[k] ?? ""} onChange={(e) => set(k, k === "price" ? typedNumber(e.target, { words: true }) : e.target.value)} aria-invalid={n.bad || undefined} className={mono ? "font-mono" : undefined} />
        {n.text && <p className={`text-xs ${n.bad ? "text-destructive" : "text-muted-foreground"}`}>{n.text}</p>}
      </div>
    );
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
      <div className="space-y-5 text-sm">
        {shown("place") && <fieldset className="space-y-3"><legend className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Signing</legend>{box("place", "the date stays blank: the notary fills it in")}</fieldset>}
        <fieldset className="space-y-3"><legend className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">{vendorLegend}</legend>{box("vendor_name")}{shown("vendor_rep") && box("vendor_rep", "who signs for the company")}{box("vendor_address")}{box("vendor_cei", "ID type, number, expiry")}
          {shown("vendor2_name") && box("vendor2_name")}{shown("vendor2_cei") && <>{box("vendor2_cei", "ID type, number, expiry")}<p className="text-muted-foreground">Both owners sign above VENDOR.</p></>}</fieldset>
        {shown("vendee_name") && <fieldset className="space-y-3"><legend className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Buyer (vendee)</legend>{box("vendee_name", "two or more buyers: join with \"and\"")}{box("vendee_address")}{box("vendee_cei", "ID type, number, expiry")}</fieldset>}
        {shown("price") && <fieldset className="space-y-2"><legend className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Price</legend>{box("price")}<p className="text-muted-foreground">{price ? <>Prints as <b className="text-foreground">{inWords(price).replace(/ PESOS/, "")} ({inFigures(price)})</b></> : "Enter the price to see it in words."}</p></fieldset>}
        <fieldset className="space-y-3"><legend className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">{carLegend}</legend>
          {box("make_type", "make, series, body type")}
          <div className="grid gap-3 sm:grid-cols-2">{box("motor_no", "engine no. on the CR", true)}{box("serial_no", "chassis no. on the CR", true)}{box("color")}{box("plate_no", undefined, true)}</div>
        </fieldset>
        <fieldset className="space-y-3"><legend className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Before printing</legend>
          {L.missing.length > 0 ? <p className="rounded-lg bg-red-50 p-3 text-red-900 dark:bg-red-500/10 dark:text-red-200">Still blank: {L.missing.map((k) => DEED_LABELS[k]).join(", ")}.</p>
            : L.tooLong.length > 0 && <p className="rounded-lg bg-red-50 p-3 text-red-900 dark:bg-red-500/10 dark:text-red-200">Some entries are too long (in red). Shorten them.</p>}
          <label className="flex items-start gap-2"><input type="checkbox" className="mt-1 size-4" checked={verified} onChange={(e) => setVerified(e.target.checked)} /> I checked the motor, chassis and plate numbers against the original OR/CR, and the names against the IDs.</label>
          <div className="flex flex-wrap gap-2">
            {/* only the details, on top of the pre-printed deed Gold Aces already has (owner, 19 Dec 2026: no full deed on plain paper) */}
            <Button disabled={!ready} onClick={() => download(false)}>Print on long bond</Button>
            <Button variant="outline" disabled={!ready} onClick={() => download(true)}>Download preview</Button>
            <Button variant="ghost" onClick={() => { setD(initial); setVerified(false); setStatus(null); }}>Start again from the sale</Button>
          </div>
          {status && <p className={status.ok ? "text-muted-foreground" : "text-destructive"} role="status">{status.text}</p>}
        </fieldset>
      </div>
      <aside className="space-y-3 lg:sticky lg:top-4 lg:self-start">
        <div className="overflow-hidden rounded border bg-white" aria-label="Live preview of the deed">
          <svg viewBox={`0 0 ${PAGE.width} ${PAGE.height}`} className="block h-auto w-full">
            <image href={FORM_URL} x="0" y="0" width={PAGE.width} height={PAGE.height} preserveAspectRatio="none" />
            <g fontFamily="'Times New Roman',Times,'Liberation Serif',serif" fontWeight="700" fill="#0a1a8a">
              {L.texts.map((t, i) => <text key={i} x={t.x.toFixed(2)} y={t.y.toFixed(2)} fontSize={t.size}>{t.t}</text>)}
            </g>
          </svg>
        </div>
        <p className="text-xs text-muted-foreground">The blue text is what <b>Print on long bond</b> prints. Use the pre-printed form, and print at <b>Actual size / 100%</b>, not &quot;Fit to page&quot;.</p>
        <details className="rounded-lg border p-3 text-sm" onToggle={(e) => { if ((e.target as HTMLDetailsElement).open && !offState) setOff(storedOffset()); }}>
          <summary className="cursor-pointer font-medium">Printer alignment</summary>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {(["x", "y"] as const).map((k) => (
              <div key={k} className="space-y-1"><Label htmlFor={`deed-off-${k}`}>{k === "x" ? "Move right (mm)" : "Move down (mm)"}</Label>
                <Input id={`deed-off-${k}`} type="number" step="0.5" value={off[k]} onChange={(e) => { setOff({ ...off, [k]: e.target.value }); try { localStorage.setItem(k === "x" ? "doas_offX" : "doas_offY", e.target.value); } catch { /* private mode */ } }} /></div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Print once on plain long bond and hold it over a blank deed. Enter how far the text must move; negative numbers move it left or up. This device remembers it.</p>
        </details>
      </aside>
    </div>
  );
}
