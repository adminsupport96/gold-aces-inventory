"use client";

import { useEffect, useState } from "react";
import { roughArWidth, type ArFont, type ArOp, type ArWidth } from "@/lib/deed/buying-ar";

// The papers the app draws whole (the acknowledgment receipt, the reservation agreement): the same ops on screen and into the PDF.
type Page = { width: number; height: number };
const SVG_FONT: Record<ArFont, { family: string; weight: number }> = {
  serif: { family: "'Times New Roman',Times,serif", weight: 400 }, serifBold: { family: "'Times New Roman',Times,serif", weight: 700 },
  sansBold: { family: "Helvetica,Arial,sans-serif", weight: 700 }, fill: { family: "Helvetica,Arial,sans-serif", weight: 400 },
};


async function paperDoc() {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const f = { serif: await doc.embedFont(StandardFonts.TimesRoman), serifBold: await doc.embedFont(StandardFonts.TimesRomanBold), sansBold: await doc.embedFont(StandardFonts.HelveticaBold), fill: await doc.embedFont(StandardFonts.Helvetica) };
  return { doc, f, black: rgb(0, 0, 0), width: ((t, s, font) => f[font].widthOfTextAtSize(t, s)) as ArWidth };
}

/** The real fonts' widths once loaded, so the preview is laid out the way the paper is. */
export function usePaperWidth(): ArWidth {
  const [width, setWidth] = useState<ArWidth>(() => roughArWidth);
  useEffect(() => { void paperDoc().then((p) => setWidth(() => p.width)).catch(() => undefined); }, []);
  return width;
}

/** The paper as a PDF file on this device. */
export async function downloadPaper(size: Page, ops: (w: ArWidth) => ArOp[], title: string, fileName: string): Promise<void> {
  const { doc, f, black, width } = await paperDoc();
  const page = doc.addPage([size.width, size.height]), H = size.height;
  for (const o of ops(width)) {
    if ("t" in o) page.drawText(o.t, { x: o.x, y: H - o.y, size: o.size, font: f[o.font], color: black });
    else page.drawLine({ start: { x: o.x1, y: H - o.y1 }, end: { x: o.x2, y: H - o.y2 }, thickness: 0.7, color: black });
  }
  doc.setTitle(title);
  const url = URL.createObjectURL(new Blob([new Uint8Array(await doc.save())], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function PaperPreview({ page, ops, label }: { page: Page; ops: ArOp[]; label: string }) {
  return (
    <aside className="lg:sticky lg:top-4 lg:self-start">
      <div className="overflow-hidden rounded border bg-white" aria-label={label}>
        <svg viewBox={`0 0 ${page.width} ${page.height}`} className="block h-auto w-full">
          {ops.map((o, i) => "t" in o
            ? <text key={i} x={o.x.toFixed(2)} y={o.y.toFixed(2)} fontSize={o.size} fontFamily={SVG_FONT[o.font].family} fontWeight={SVG_FONT[o.font].weight} fill="#000" style={{ whiteSpace: "pre" }}>{o.t}</text>
            : <line key={i} x1={o.x1} y1={o.y1} x2={o.x2} y2={o.y2} stroke="#000" strokeWidth={0.7} />)}
        </svg>
      </div>
    </aside>
  );
}
