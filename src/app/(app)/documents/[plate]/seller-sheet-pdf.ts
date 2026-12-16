"use client";

import { clean } from "@/lib/deed/layout";
import type { SellerSheet } from "@/lib/deed/seller-sheet";

/** The seller's sheet as a one-page A4 PDF. No logo or company anywhere, its hidden properties included (pdf-lib's own are switched off). */
export async function sellerSheetPdf(sheet: SellerSheet): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.setTitle("Deed details");
  const [regular, bold] = [await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold)];
  const page = doc.addPage([595.28, 841.89]);
  const left = 64, labelW = 110, right = 595.28 - 64;
  let y = 841.89 - 80;
  const line = (t: string, x: number, size: number, font = regular, color = rgb(0, 0, 0)) => page.drawText(clean(t), { x, y, size, font, color });
  const wrap = (t: string, width: number, size: number) => {
    const out: string[] = []; let cur = "";
    for (const w of clean(t).split(" ")) { const next = cur ? `${cur} ${w}` : w; if (regular.widthOfTextAtSize(next, size) > width && cur) { out.push(cur); cur = w; } else cur = next; }
    return [...out, cur];
  };
  line(sheet.title, left, 16, bold); y -= 22;
  line(sheet.note, left, 11, regular, rgb(0.3, 0.3, 0.3)); y -= 36;
  for (const s of sheet.sections) {
    line(s.heading, left, 12, bold); y -= 8;
    page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 0.5, color: rgb(0.6, 0.6, 0.6) }); y -= 20;
    for (const [label, value] of s.rows) {
      line(label, left, 11, regular, rgb(0.3, 0.3, 0.3));
      for (const [i, part] of wrap(value, right - left - labelW, 11).entries()) { if (i) y -= 15; line(part, left + labelW, 11, bold); }
      y -= 22;
    }
    y -= 18;
  }
  return doc.save();
}
