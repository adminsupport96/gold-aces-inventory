"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { amountLine, AR_PAGE, arFileName, arLayout, roughArWidth, type ArFont, type ArInput, type ArWidth } from "@/lib/deed/buying-ar";

const LABELS: Record<keyof ArInput, string> = {
  received_by: "Received by (the seller)", amount: "Amount received", method: "Paid in", from: "Payment from", paying_for: "Paying for",
  make_type: "Make / Type", motor_no: "Motor No.", serial_no: "Serial No.", color: "Color", plate_no: "Plate No.",
  date: "Date received", place: "Place", breakdown: "Breakdown (one line each)", total: "Total",
};
const SVG_FONT: Record<ArFont, { family: string; weight: number }> = {
  serif: { family: "'Times New Roman',Times,serif", weight: 400 }, serifBold: { family: "'Times New Roman',Times,serif", weight: 700 },
  sansBold: { family: "Helvetica,Arial,sans-serif", weight: 700 }, fill: { family: "Helvetica,Arial,sans-serif", weight: 400 },
};

/** The acknowledgment receipt the seller signs when Gold Aces pays for the car: prefilled, checked by a person, printed whole on short bond. Nothing is saved. */
export function BuyingArForm({ plate, initial }: { plate: string; initial: ArInput }) {
  const [d, setD] = useState(initial);
  const [width, setWidth] = useState<ArWidth>(() => roughArWidth);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  // the real fonts' widths, so the preview wraps the way the paper does
  useEffect(() => {
    void import("pdf-lib").then(async ({ PDFDocument, StandardFonts }) => {
      const doc = await PDFDocument.create();
      const f = { serif: await doc.embedFont(StandardFonts.TimesRoman), serifBold: await doc.embedFont(StandardFonts.TimesRomanBold), sansBold: await doc.embedFont(StandardFonts.HelveticaBold), fill: await doc.embedFont(StandardFonts.Helvetica) };
      setWidth(() => (t: string, s: number, font: ArFont) => f[font].widthOfTextAtSize(t, s));
    }).catch(() => undefined);
  }, []);

  const L = useMemo(() => arLayout(d, width), [d, width]);
  const set = (k: keyof ArInput, v: string) => setD({ ...d, [k]: v });

  async function download() {
    setStatus({ ok: true, text: "Preparing the file…" });
    try {
      const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
      const doc = await PDFDocument.create();
      const f = { serif: await doc.embedFont(StandardFonts.TimesRoman), serifBold: await doc.embedFont(StandardFonts.TimesRomanBold), sansBold: await doc.embedFont(StandardFonts.HelveticaBold), fill: await doc.embedFont(StandardFonts.Helvetica) };
      const page = doc.addPage([AR_PAGE.width, AR_PAGE.height]);
      const H = AR_PAGE.height;
      for (const o of arLayout(d, (t, s, font) => f[font].widthOfTextAtSize(t, s)).ops) {
        if ("t" in o) page.drawText(o.t, { x: o.x, y: H - o.y, size: o.size, font: f[o.font], color: rgb(0, 0, 0) });
        else page.drawLine({ start: { x: o.x1, y: H - o.y1 }, end: { x: o.x2, y: H - o.y2 }, thickness: 0.7, color: rgb(0, 0, 0) });
      }
      doc.setTitle("Acknowledgment Receipt");
      const url = URL.createObjectURL(new Blob([new Uint8Array(await doc.save())], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url; a.download = arFileName(plate, d.date || new Date().toISOString().slice(0, 10));
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setStatus({ ok: true, text: "Saved. Print it on short bond (Letter) at Actual size / 100%." });
    } catch (e) { setStatus({ ok: false, text: `Could not make the file. ${e instanceof Error ? e.message : ""}` }); }
  }

  const box = (k: keyof ArInput, hint?: string, extra?: { mono?: boolean; type?: string; placeholder?: string }) => (
    <div className="space-y-1">
      <Label htmlFor={`ar-${k}`}>{LABELS[k]}{hint && <span className="font-normal text-muted-foreground"> · {hint}</span>}</Label>
      <Input id={`ar-${k}`} type={extra?.type} value={d[k]} placeholder={extra?.placeholder} onChange={(e) => set(k, e.target.value)} className={extra?.mono ? "font-mono" : undefined} />
    </div>
  );
  const words = amountLine(d.amount, d.method);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
      <div className="space-y-5 text-sm">
        <fieldset className="space-y-3"><legend className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">The payment</legend>
          {box("received_by")}
          <div className="grid gap-3 sm:grid-cols-2">{box("amount", "pesos")}<div className="space-y-1">
            <Label htmlFor="ar-method">{LABELS.method}</Label>
            <NativeSelect id="ar-method" value={d.method} onChange={(e) => set("method", e.target.value)}>{["Cash", "Cheque"].map((m) => <option key={m}>{m}</option>)}</NativeSelect>
          </div></div>
          <p className="text-muted-foreground">{words ? <>Prints as <b className="text-foreground">{words}</b></> : "Enter the amount to see it in words."}</p>
          {box("from", "blank to fill in by hand")}{box("paying_for", "e.g. full payment, partial payment & SOA payment")}
        </fieldset>
        <fieldset className="space-y-3"><legend className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">The car, from the CR</legend>
          {box("make_type")}
          <div className="grid gap-3 sm:grid-cols-2">{box("motor_no", undefined, { mono: true })}{box("serial_no", "chassis no.", { mono: true })}{box("color")}{box("plate_no", undefined, { mono: true })}</div>
        </fieldset>
        <fieldset className="space-y-3"><legend className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Received</legend>
          <div className="grid gap-3 sm:grid-cols-2">{box("date", undefined, { type: "date" })}{box("place")}</div>
          <div className="space-y-1">
            <Label htmlFor="ar-breakdown">{LABELS.breakdown}</Label>
            <textarea id="ar-breakdown" rows={5} value={d.breakdown} onChange={(e) => set("breakdown", e.target.value)} placeholder={"Agreed price 700,000.00\nSOA payment 449,952.00\nRemaining balance 60,000.00"}
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50" />
            {L.dropped > 0 && <p className="text-xs text-destructive">{L.dropped} line{L.dropped > 1 ? "s do" : " does"} not fit in the box and will not print.</p>}
          </div>
          {box("total", "blank to fill in by hand")}
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <Button onClick={download}>Download AR (PDF)</Button>
          <Button variant="ghost" onClick={() => { setD(initial); setStatus(null); }}>Start again from the car</Button>
        </div>
        {status && <p className={status.ok ? "text-muted-foreground" : "text-destructive"} role="status">{status.text}</p>}
      </div>
      <aside className="lg:sticky lg:top-4 lg:self-start">
        <div className="overflow-hidden rounded border bg-white" aria-label="Live preview of the acknowledgment receipt">
          <svg viewBox={`0 0 ${AR_PAGE.width} ${AR_PAGE.height}`} className="block h-auto w-full">
            {L.ops.map((o, i) => "t" in o
              ? <text key={i} x={o.x.toFixed(2)} y={o.y.toFixed(2)} fontSize={o.size} fontFamily={SVG_FONT[o.font].family} fontWeight={SVG_FONT[o.font].weight} fill="#000">{o.t}</text>
              : <line key={i} x1={o.x1} y1={o.y1} x2={o.x2} y2={o.y2} stroke="#000" strokeWidth={0.7} />)}
          </svg>
        </div>
      </aside>
    </div>
  );
}
