import { describe, expect, it } from "vitest";
import { StandardFonts, PDFDocument } from "pdf-lib";
import { AGREEMENT_PAGE, agreementLayout, balanceOf, papersToTick, type AgreementInput } from "@/lib/deed/agreement";
import type { ArWidth } from "@/lib/deed/buying-ar";

const base: AgreementInput = {
  seller_name: "Maria Santos Reyes", seller_status: "", seller_address: "Mandaue City, Cebu", buyer_name: "Gold Aces Car Display Center", buyer_status: "", buyer_address: "Mandaue City, Cebu",
  reservation: "50,000", price: "1,277,500", balance: "1,227,500.00", office: "Gold Aces Car Display Center", make_type: "2019 NISSAN TERRA 2.5L EL MPV", motor_no: "YD25790519T", serial_no: "MNTCC40237004685", plate_no: "NKF 4771",
  date: "2026-12-22", place: "Mandaue City, Cebu", papers: ["cr", "or"],
};
const said = (d: AgreementInput) => agreementLayout(d).ops.flatMap((o) => ("t" in o ? [o.t] : []));

describe("the reservation agreement", () => {
  it("ticks the papers of each kind of buying", () => {
    expect(papersToTick("clean", true).sort()).toEqual(["cr", "or", "owner_id", "sparekey"]);
    expect(papersToTick("company_encumbered", false).sort()).toEqual(["board", "chattel", "corp_deed", "corp_id", "cr", "or", "promissory", "sec_cert", "sec_id"]);
    expect(said(base).filter((t) => t === "X")).toHaveLength(2);
  });
  it("works out the balance, and leaves it blank when it cannot", () => {
    expect(balanceOf("700,000.00", "50,000")).toBe("650,000.00");
    expect([balanceOf("", "50,000"), balanceOf("700,000", ""), balanceOf("50,000", "50,000")]).toEqual(["", "", ""]);
  });
  it("keeps everything on the page with the real fonts, long values too", async () => {
    const doc = await PDFDocument.create();
    const f = { serif: await doc.embedFont(StandardFonts.TimesRoman), serifBold: await doc.embedFont(StandardFonts.TimesRomanBold), sansBold: await doc.embedFont(StandardFonts.HelveticaBold), fill: await doc.embedFont(StandardFonts.Helvetica) };
    const w: ArWidth = (t, s, font) => f[font].widthOfTextAtSize(t, s);
    const long = { ...base, seller_address: "Block 12 Lot 34 Sampaguita Street, Villa Esperanza Subdivision, Barangay Casuntingan, Mandaue City, Cebu", date: "2026-11-22" };
    for (const d of [base, long, { ...base, date: "", reservation: "", papers: [] }]) {
      const { ops, tooLong } = agreementLayout(d, w);
      expect(tooLong).toEqual([]);
      for (const o of ops) {
        expect("t" in o ? o.x + w(o.t, o.size, o.font) : o.x2, "t" in o ? o.t : "line").toBeLessThanOrEqual(AGREEMENT_PAGE.width - 36);
        expect("t" in o ? o.y : o.y1).toBeLessThan(AGREEMENT_PAGE.height - 36);
      }
    }
    expect(agreementLayout({ ...base, seller_name: "X".repeat(90) }, w).tooLong).toEqual(["seller_name"]);
  });
  it("a blank buyer leaves its blanks empty everywhere, the signature and the notary's part too", () => {
    const t = said({ ...base, buyer_name: "", buyer_address: "", office: "" }).join(" ");
    expect(t).not.toMatch(/gold aces/i);
    expect(t.match(/MARIA SANTOS REYES/g)).toHaveLength(3);
  });
  it("prints the names, the money and the date in their blanks", () => {
    const t = said(base);
    expect(t.join(" ")).toMatch(/ONE MILLION TWO HUNDRED .* ONLY \(1,277,500\.00\)/);
    for (const v of ["MARIA SANTOS REYES", "PHP 50,000.00", "PHP 1,227,500.00", "22nd", "December"]) expect(t).toContain(v);
  });
});
