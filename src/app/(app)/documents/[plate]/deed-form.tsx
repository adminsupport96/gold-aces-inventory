"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { A4, deedA4 } from "@/lib/deed/a4";
import { DEED_LABELS, deedLayout, inFigures, inWords, MIN_SIZE, PAGE, parsePrice, roughWidth, type DeedInput, type Width } from "@/lib/deed/layout";

const FORM_URL = "/deed/doas-form.jpg";
const PT_PER_MM = 72 / 25.4;
const ack: Partial<Record<keyof DeedInput, string>> = { vendor_name: "ack_name_1", vendee_name: "ack_name_2", vendor_cei: "ack_cei_1", vendee_cei: "ack_cei_2" };
/** This device's printer alignment, kept between visits. */
function storedOffset(): { x: string; y: string } {
  try { return { x: localStorage.getItem("doas_offX") ?? "0", y: localStorage.getItem("doas_offY") ?? "0" }; } catch { return { x: "0", y: "0" }; }
}
const fitKey: Partial<Record<keyof DeedInput, string>> = { vendor_cei: "ack_cei_1", vendee_cei: "ack_cei_2" };

/** The deed of absolute sale from Gold Aces to the buyer, on the pre-printed long bond form: filled from the sale, checked by a person, printed as a PDF. */
const NONE: (keyof DeedInput)[] = [];

export function DeedForm({ plate, initial, open = NONE, vendorLegend = "Seller (vendor): Gold Aces", resetLabel = "Start again from the sale" }: {
  plate: string; initial: DeedInput; /** blanks left empty on purpose (the seller's open deed) */ open?: (keyof DeedInput)[]; vendorLegend?: string; resetLabel?: string;
}) {
  const shown = (k: keyof DeedInput) => !open.includes(k);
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
  const readyA4 = !L.missing.length && verified; // on plain A4 the text wraps: the form's blank lengths do not apply
  const price = parsePrice(d.price);

  function fitNote(k: keyof DeedInput): { text: string; bad: boolean } {
    const keys = [fitKey[k] ?? k, ...(ack[k] && !fitKey[k] ? [ack[k]!] : [])];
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

  /** The whole deed on a plain A4 sheet: the form's wording with the details in the text, no pre-printed form needed. */
  async function downloadA4() {
    setStatus({ ok: true, text: "Preparing the A4 file…" });
    try {
      const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
      const doc = await PDFDocument.create();
      const reg = await doc.embedFont(StandardFonts.TimesRoman), bold = await doc.embedFont(StandardFonts.TimesRomanBold);
      const r = deedA4(d, (t, s, b) => (b ? bold : reg).widthOfTextAtSize(t, s), open);
      const page = doc.addPage([A4.width, A4.height]);
      for (const l of r.lines) page.drawText(l.t, { x: l.x, y: A4.height - l.y, size: l.size, font: l.bold ? bold : reg, color: rgb(0, 0, 0) });
      doc.setTitle("Deed of Absolute Sale");
      const url = URL.createObjectURL(new Blob([new Uint8Array(await doc.save())], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url; a.download = `DOAS_${plate}_${new Date().toISOString().slice(0, 10)}_A4.pdf`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setStatus({ ok: !r.overflow, text: r.overflow ? "Saved, but it runs past one page: shorten the longest entries." : "A4 file saved. Print it on plain A4 paper." });
    } catch (e) { setStatus({ ok: false, text: `Could not make the file. ${e instanceof Error ? e.message : ""}` }); }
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
      setStatus({ ok: true, text: withForm ? "Preview saved." : "Saved. Print it on the pre-printed long bond form at Actual size / 100%, not Fit to page." });
    } catch (e) { setStatus({ ok: false, text: `Could not make the file. ${e instanceof Error ? e.message : ""}` }); }
  }

  const box = (k: keyof DeedInput, hint?: string, mono = false) => {
    const n = fitNote(k);
    return (
      <div className="space-y-1">
        <Label htmlFor={`deed-${k}`}>{DEED_LABELS[k]}{hint && <span className="font-normal text-muted-foreground"> · {hint}</span>}</Label>
        <Input id={`deed-${k}`} value={d[k]} onChange={(e) => set(k, e.target.value)} aria-invalid={n.bad || undefined} className={mono ? "font-mono" : undefined} />
        {n.text && <p className={`text-xs ${n.bad ? "text-destructive" : "text-muted-foreground"}`}>{n.text}</p>}
      </div>
    );
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
      <div className="space-y-5 text-sm">
        {shown("place") && <fieldset className="space-y-3"><legend className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Signing</legend>{box("place", "the date stays blank: the notary fills it in")}</fieldset>}
        <fieldset className="space-y-3"><legend className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">{vendorLegend}</legend>{box("vendor_name")}{box("vendor_address")}{box("vendor_cei", "ID type, number, expiry")}</fieldset>
        {shown("vendee_name") && <fieldset className="space-y-3"><legend className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Buyer (vendee)</legend>{box("vendee_name", "two or more buyers: join with \"and\"")}{box("vendee_address")}{box("vendee_cei", "ID type, number, expiry")}</fieldset>}
        {shown("price") && <fieldset className="space-y-2"><legend className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Price</legend>{box("price")}<p className="text-muted-foreground">{price ? <>Prints as <b className="text-foreground">{inWords(price).replace(/ PESOS/, "")} ({inFigures(price)})</b></> : "Enter the price to see it in words."}</p></fieldset>}
        <fieldset className="space-y-3"><legend className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">The car, from the CR</legend>
          {box("make_type", "make, series, body type")}
          <div className="grid gap-3 sm:grid-cols-2">{box("motor_no", "engine no. on the CR", true)}{box("serial_no", "chassis no. on the CR", true)}{box("color")}{box("plate_no", undefined, true)}</div>
        </fieldset>
        <fieldset className="space-y-3"><legend className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Before printing</legend>
          {L.missing.length > 0 ? <p className="rounded-lg bg-red-50 p-3 text-red-900 dark:bg-red-500/10 dark:text-red-200">Still blank: {L.missing.map((k) => DEED_LABELS[k]).join(", ")}.</p>
            : L.tooLong.length > 0 && <p className="rounded-lg bg-red-50 p-3 text-red-900 dark:bg-red-500/10 dark:text-red-200">Some entries are too long for the long bond form&apos;s blanks (marked in red): shorten them. Plain A4 is not affected.</p>}
          <label className="flex items-start gap-2"><input type="checkbox" className="mt-1 size-4" checked={verified} onChange={(e) => setVerified(e.target.checked)} /> I checked the motor, chassis and plate numbers against the original OR/CR, and the names against the IDs.</label>
          <div className="flex flex-wrap gap-2">
            {/* the pre-printed long bond form is the deed Gold Aces uses (owner, 19 Dec 2026): its print file comes first; plain A4 only when the form runs out */}
            <Button disabled={!ready} onClick={() => download(false)}>Print on long bond</Button>
            <Button variant="outline" disabled={!ready} onClick={() => download(true)}>Download preview</Button>
            <Button variant="outline" disabled={!readyA4} onClick={() => void downloadA4()}>Plain A4 instead</Button>
            <Button variant="ghost" onClick={() => { setD(initial); setVerified(false); setStatus(null); }}>{resetLabel}</Button>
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
        <p className="text-xs text-muted-foreground">The picture shows the pre-printed long bond form: the blue text is what <b>Print on long bond</b> prints, nothing else. Put the pre-printed form in the printer and print at <b>Actual size / 100%</b>, not &quot;Fit to page&quot;. <b>Plain A4 instead</b> prints the whole deed, wording too, on plain A4 paper, for when there is no form.</p>
        <details className="rounded-lg border p-3 text-sm" onToggle={(e) => { if ((e.target as HTMLDetailsElement).open && !offState) setOff(storedOffset()); }}>
          <summary className="cursor-pointer font-medium">Printer alignment</summary>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {(["x", "y"] as const).map((k) => (
              <div key={k} className="space-y-1"><Label htmlFor={`deed-off-${k}`}>{k === "x" ? "Move right (mm)" : "Move down (mm)"}</Label>
                <Input id={`deed-off-${k}`} type="number" step="0.5" value={off[k]} onChange={(e) => { setOff({ ...off, [k]: e.target.value }); try { localStorage.setItem(k === "x" ? "doas_offX" : "doas_offY", e.target.value); } catch { /* private mode */ } }} /></div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Print once on plain long bond, lay it over a blank deed and hold both to the light. Enter how far the text must move; negative numbers move it left or up. This device remembers it.</p>
        </details>
      </aside>
    </div>
  );
}
