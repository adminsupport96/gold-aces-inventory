import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import stamped from "./fixtures/ocr/cr-stamped.json";
import crOld from "./fixtures/ocr/cr-old.json";
import type { OcrLine } from "@/lib/docs/ocr/client";
import { mendLabels } from "@/lib/docs/ocr/labels";
import { readOrcr } from "@/lib/docs/ocr/orcr";
import { fillGaps, lookAgain } from "@/lib/docs/ocr/second-look";

// Three looks at one real photocopied CR with a stamp across it (24 Dec 2026), the numbers replaced and the owner left out.
const { first, gray, small } = stamped as Record<"first" | "gray" | "small", OcrLine[]>;
const line = (text: string): OcrLine => ({ text, score: 1, x0: 0, y0: 0, x1: 100, y1: 20 });

describe("a CR with a stamp across it", () => {
  it("reads the engine number under a misread label, and the make without the stamp's letter", () => {
    expect(readOrcr("cr", first).values).toMatchObject({ motorNo: "L15ZB0000001", chassisNo: "MRHGN2620MT000001", make: "HONDA" });
  });

  it("marks a CR number with a digit too many", () => {
    const r = readOrcr("cr", first);
    expect(r.values.documentNumber).toBe("123456748-0");
    expect(r.unsure).toContain("documentNumber");
  });

  it("fills the series and the CR number from the second looks", async () => {
    const photo = { base64: (await sharp({ create: { width: 40, height: 30, channels: 3, background: "#888" } }).jpeg().toBuffer()).toString("base64"), mime: "image/jpeg" };
    const lines = vi.fn().mockResolvedValueOnce(gray).mockResolvedValueOnce(small);
    const r = await lookAgain(readOrcr("cr", first), photo, lines);
    expect(r.values).toMatchObject({ documentNumber: "12345678-0", series: "CITY", make: "HONDA", motorNo: "L15ZB0000001", yearModel: "2021", bodyType: "SEDAN", fuel: "GAS" });
    expect(r.unsure).toEqual(["series"]); // only one look saw it
    expect(r.values.lender).toBeUndefined();
  });

  it("reads a whole CR once, and keeps the first reading when a look fails", async () => {
    const lines = vi.fn().mockRejectedValue(new Error("down"));
    const whole = readOrcr("cr", crOld as OcrLine[]);
    expect(await lookAgain(whole, { base64: "", mime: "image/jpeg" }, lines)).toBe(whole);
    expect(lines).not.toHaveBeenCalled();
    const gap = readOrcr("cr", first);
    expect((await lookAgain(gap, { base64: "", mime: "image/jpeg" }, lines)).values).toEqual(gap.values);
  });

  it("never takes a piece of the stamp above the label as the series", () => {
    const at = (text: string, x0: number, y0: number, x1: number, y1: number): OcrLine => ({ text, score: 1, x0, y0, x1, y1 });
    const cr = [at("CERTIFICATE OF REGISTRATION", 294, 359, 897, 396), at("CHASSIS NO.", 1759, 552, 1954, 591), at("OSERIES", 758, 707, 911, 783), at("TA", 948, 672, 1064, 722), at("BODY TYPE", 1263, 746, 1433, 777)];
    expect(readOrcr("cr", cr).values.series).toBeUndefined();
    expect(readOrcr("cr", [...cr, at("CITY", 1080, 763, 1230, 839)]).values.series).toBe("CITY");
  });

  it("marks a value the looks read differently", () => {
    const of = (series: string) => ({ layout: "cr_old" as const, values: { series }, unsure: [] });
    expect(fillGaps({ layout: "cr_old", values: {}, unsure: [] }, [of("CITY"), of("CITY E")])).toMatchObject({ values: { series: "CITY" }, unsure: ["series"] });
  });
});

describe("a misread label", () => {
  const words = ["ENGINE NO", "SERIES", "MAKE", "BODY TYPE"];
  const mended = (t: string) => mendLabels([line(t)], words)[0].text;
  it("is put right", () => { expect(mended("ENGWENO.")).toBe("ENGINE NO"); expect(mended("OSERIES")).toBe("SERIES"); });
  it("leaves values and short words alone", () => { for (const v of ["SEDAN", "SIERRA", "MATE", "L15ZB0000001", "RANGER", "CITY"]) expect(mended(v)).toBe(v); });
});
