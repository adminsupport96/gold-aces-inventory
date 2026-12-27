import { describe, expect, it } from "vitest";
import crOld from "./fixtures/ocr/cr-old.json";
import orLtms from "./fixtures/ocr/or-ltms.json";
import crLtms from "./fixtures/ocr/cr-ltms.json";
import { ltoOffice, replyOfLines, scanToForm, transOf } from "@/lib/cars/car-scan";
import type { OcrLine } from "@/lib/docs/ocr/client";
import { isStuckRead, REQUIRED } from "@/lib/docs/ocr/fields";
import { valueNear } from "@/lib/docs/ocr/labels";
import { readOrcr } from "@/lib/docs/ocr/orcr";
import { checkChassis } from "@/lib/cars/standards";

// The fixtures are the OCR lines of a real old-format CR and a real LTMS OR, with every name and number replaced (ocr/README.md).
const cr = crOld as OcrLine[];
const or = orLtms as OcrLine[];
const edit = (lines: OcrLine[], text: string, patch: Partial<OcrLine>) => lines.map((l) => (l.text === text ? { ...l, ...patch } : l));

describe("reading the CR", () => {
  // the LTMS CR (computer-printed, labels over values: MAKE/BRAND, COLOR, TYPE OF FUEL, CLASSIFICATION...), a real scan of 5 Dec 2026, names and numbers replaced
  it("reads the LTMS CR, color, CR number and file number included", () => {
    const r = readOrcr("cr", crLtms as OcrLine[]);
    expect(r.values).toMatchObject({
      documentNumber: "0100000001", fileNo: "070100000000001", plate: "ABC1234", make: "MAZDA", series: "CX-9 2.5 AWD AT", yearModel: "2018", color: "SNOW FLAKE WHITE PEARL", bodyType: "SUV",
      fuel: "GAS", chassisNo: "JM7TC4WLAJ0000001", motorNo: "PY00000001", ownerName: "JUAN P DELA CRUZ",
    });
  });

  it("fills Add a car from the LTMS CR: SUV from SPORTS UTILITY VEHICLE, and N/A read as NIA is no bank", () => {
    expect(scanToForm(replyOfLines(crLtms as OcrLine[])!)).toEqual({
      values: { plate: "ABC1234", make: "MAZDA", model_variant: "CX-9 2.5 AWD AT", year_model: "2018", color: "SNOW FLAKE WHITE PEARL", body_type: "SUV", fuel: "GAS", trans: "AT", reg_owner_name: "JUAN P DELA CRUZ", mo_file: "LAPU-LAPU" },
      unread: [],
    });
  });

  it("reads the old CR", () => {
    const r = readOrcr("cr", cr);
    expect(r.layout).toBe("cr_old");
    expect(r.values).toEqual({
      documentNumber: "100000001", fileNo: "0701-00000000001", make: "FORD", series: "RANGER DBL 2.2L", yearModel: "2017", bodyType: "PICK-UP",
      fuel: "DIESEL", chassisNo: "MNCUMFF80HW000001", motorNo: "P4AT0000001", ownerName: "JUAN P DELA CRUZ", fieldOffice: "LTO REGION 7 REGISTRATION UNIT",
    });
    expect(r.values.plate).toBeUndefined(); // the plate box is blank on this CR
    expect(r.unsure).toEqual([]);
  });

  it("marks a low-confidence value", () => {
    expect(readOrcr("cr", edit(cr, "MNCUMFF80HW000001", { score: 0.85 })).unsure).toContain("chassisNo");
  });

  it("keeps a value that breaks the format, marked", () => {
    const r = readOrcr("cr", edit(cr, "MNCUMFF80HW000001", { text: "MNCUMFF80HW00001" }));
    expect(r.values.chassisNo).toBe("MNCUMFF80HW00001");
    expect(r.unsure).toContain("chassisNo");
  });

  it("finds no CR values on an OR", () => {
    const r = readOrcr("cr", or);
    expect(r.layout).toBe("unknown");
    for (const f of REQUIRED.cr) expect(r.values[f]).toBeUndefined();
  });
});

describe("reading the OR", () => {
  it("reads the LTMS OR", () => {
    const r = readOrcr("or", or);
    expect(r.layout).toBe("or_ltms");
    expect(r.values).toMatchObject({
      plate: "ZZT4821", color: "COOL WHITE", yearModel: "2017", fuel: "DIESEL", ownerName: "DELA CRUZ, JUAN P",
      documentNumber: "0760-000000000001", documentDate: "2026-05-13", validUntil: "2027-05-01", fileNo: "070100000000001",
    });
    expect(r.unsure).toEqual([]);
  });

  it("finds no OR values on a CR", () => {
    const r = readOrcr("or", cr);
    expect(r.layout).toBe("unknown");
    for (const f of REQUIRED.or) expect(r.values[f]).toBeUndefined();
  });
});

describe("finding a value by its label", () => {
  const line = (text: string, y: number): OcrLine => ({ text, score: 1, x0: 60, y0: y, x1: 300, y1: y + 28 });
  it("never takes a label as a value", () => {
    const lines = [line("COMPLETE OWNERS NAME", 100), line("ENCUMBERED TO", 135)];
    expect(valueNear(lines, ["OWNER"], () => true, ["OWNER", "ENCUMBERED"])).toBeNull();
  });
  it("skips a smudge read with low confidence", () => {
    const lines = [line("ENCUMBERED TO", 100), { ...line("TV", 130), score: 0.48 }];
    expect(valueNear(lines, ["ENCUMBERED TO"], () => true, ["ENCUMBERED"])).toBeNull();
  });
  it("takes the line just below", () => {
    const lines = [line("COMPLETE OWNERS NAME", 100), line("JUAN P DELA CRUZ", 130)];
    expect(valueNear(lines, ["OWNERS NAME"], () => true, ["OWNER"])?.value).toBe("JUAN P DELA CRUZ");
  });
});

describe("the chassis number", () => {
  it("is 17 letters and digits without I, O or Q", () => {
    expect(checkChassis("MNCUMFF80HW000001")).toEqual({ ok: true, value: "MNCUMFF80HW000001" });
    expect(checkChassis("mncumff80hw 000001")).toEqual({ ok: true, value: "MNCUMFF80HW000001" });
    expect(checkChassis("JMYXTGA2WPTCO0950").ok).toBe(false);
    expect(checkChassis("MNCUMFF80HW00001").ok).toBe(false);
  });
});

describe("which label a value belongs to (fake values, the positions of real photos of 2026-12-03)", () => {
  const box = (text: string, x0: number, y0: number, x1: number, y1: number): OcrLine => ({ text, score: 1, x0, y0, x1, y1 });
  const any = () => true;

  it("gives the engine its own value on a tilted CR, where the chassis value sits on ENGINE NO's row", () => {
    const lines = [box("ENGINE NO", 587, 637, 670, 651), box("CHASSIS NO", 828, 634, 926, 646), box("P4AT0000002", 635, 652, 799, 670), box("MNCUMFF80HW000002", 901, 650, 1044, 662)];
    const words = ["ENGINE NO", "CHASSIS NO"];
    expect(valueNear(lines, ["ENGINE NO"], any, words)?.value).toBe("P4AT0000002");
    expect(valueNear(lines, ["CHASSIS NO"], any, words)?.value).toBe("MNCUMFF80HW000002");
  });

  it("takes a value from the label on its row, not a heading above or a right-aligned label just below (the LTMS OR)", () => {
    const lines = [
      box("PAYMENT DETAILS", 302, 664, 496, 696), box("Transaction No:", 216, 705, 351, 732), box("Plate No:", 218, 741, 357, 779), box("ZZT0002", 356, 737, 498, 775),
      box("File No:", 284, 771, 353, 796), box("070100000000002", 362, 765, 519, 794),
      box("RECEIVED FROM (Last Name, First Name Middle Name)", 180, 448, 659, 486), box("DELA CRUZ, JUAN Q", 184, 483, 417, 516), box("ADDRESS (No. Street)", 189, 514, 735, 557),
    ];
    const words = ["PAYMENT DETAILS", "TRANSACTION NO", "PLATE NO", "FILE NO", "RECEIVED FROM", "ADDRESS"];
    expect(valueNear(lines, ["PLATE NO"], any, words)?.value).toBe("ZZT0002");
    expect(valueNear(lines, ["FILE NO"], any, words)?.value).toBe("070100000000002");
    expect(valueNear(lines, ["RECEIVED FROM"], (v) => !v.includes("("), words)?.value).toBe("DELA CRUZ, JUAN Q"); // a name, not the "(Last Name, ...)" hint
  });

  it("cuts the rest of a label's line at the next label", () => {
    const lines = [box("CR 100000002. DATE: 01/02/2020", 400, 560, 960, 600)];
    expect(valueNear(lines, ["CR"], any, ["CR", "DATE"])?.value).toBe("100000002.");
  });

  it("marks both details unsure when one value was given to two", () => {
    const r = readOrcr("cr", edit(cr, "P4AT0000001", { text: "MNCUMFF80HW000001" }));
    expect(r.values.motorNo).toBe("MNCUMFF80HW000001");
    expect(r.unsure).toEqual(expect.arrayContaining(["motorNo", "chassisNo"]));
  });
});

// the CR has no transmission box: the series often ends with it ("CX-9 2.5 AWD AT", "VIOS 1.3 E M/T", "CITY 1.5 E CVT")
it("reads the transmission from the series", () => {
  expect(transOf("CX-9 2.5 AWD AT")).toBe("AT");
  expect(transOf("VIOS 1.3 E M/T")).toBe("MT");
  expect(transOf("HILUX 2.4 G 4X2 MT")).toBe("MT");
  expect(transOf("CITY 1.5 E CVT")).toBe("CVT");
  expect(transOf("INNOVA 2.8 E A/T")).toBe("AT");
  expect(transOf("MONTERO SPORT GLS AUTOMATIC")).toBe("AT");
  expect(transOf("TERRA 2.5L VL 4X2")).toBeNull();
  expect(transOf("MATIC LX")).toBeNull(); // a word that only contains the letters
  expect(transOf(null)).toBeNull();
});

describe("isStuckRead (the Read again button for a reading cut off)", () => {
  const now = Date.parse("2026-12-09T10:00:00Z");
  const cr = { archive: null, archive_tag: null, doc_types: ["certificate_of_registration"], doc_types_source: "manual", read_at: null as string | null, created_at: "2026-12-09T09:00:00Z" };
  it("an OR or CR waiting or being read for over 10 minutes is stuck", () => {
    expect(isStuckRead({ ...cr, read_status: "pending" }, now)).toBe(true);
    expect(isStuckRead({ ...cr, read_status: "reading", read_at: "2026-12-09T09:45:00Z" }, now)).toBe(true);
  });
  it("a reading started in the last 10 minutes, a finished one, or another paper is not", () => {
    expect(isStuckRead({ ...cr, read_status: "reading", read_at: "2026-12-09T09:55:00Z" }, now)).toBe(false);
    expect(isStuckRead({ ...cr, read_status: "to_check" }, now)).toBe(false);
    expect(isStuckRead({ ...cr, doc_types: ["deed_of_sale"], read_status: "pending" }, now)).toBe(false);
    expect(isStuckRead({ ...cr, archive: "transfer", archive_tag: "OR", read_status: "pending" }, now)).toBe(true);
  });
});

describe("the owner's address on the CR (16 Dec 2026)", () => {
  it("is a CR box a person checks, kept in capitals up to 300 characters, and fills the car's owner's address", async () => {
    const { checkOrcrValue, CR_FIELDS, REQUIRED } = await import("@/lib/docs/ocr/fields");
    const { carValueOf, CAR_COLUMN } = await import("@/lib/docs/ocr/car-fields");
    expect(CR_FIELDS).toContain("ownerAddress");
    expect(REQUIRED.cr).not.toContain("ownerAddress");
    expect(checkOrcrValue("ownerAddress", "12 mango st,  lahug, cebu city")).toEqual({ ok: true, value: "12 MANGO ST, LAHUG, CEBU CITY" });
    expect(checkOrcrValue("ownerAddress", "- TOWER A UNIT 50, CEBU")).toEqual({ ok: true, value: "TOWER A UNIT 50, CEBU" });
    expect(checkOrcrValue("ownerAddress", "A".repeat(301)).ok).toBe(false);
    expect(checkOrcrValue("ownerAddress", "A".repeat(200)).ok).toBe(true);
    expect(CAR_COLUMN.ownerAddress).toBe("reg_owner_address");
    expect(carValueOf("ownerAddress", "LAHUG CEBU")).toBe("LAHUG CEBU");
  });
});

describe("the LTO office (the Field Office printed on the CR, 19 Dec 2026)", () => {
  it("reads it from both real CRs, even glued to its label or with the label misread", () => {
    expect(readOrcr("cr", cr).values.fieldOffice).toBe("LTO REGION 7 REGISTRATION UNIT"); // "Field OfficeLTO REGION 7 ..."
    expect(readOrcr("cr", crLtms as OcrLine[]).values.fieldOffice).toBe("LAPU-LAPU CITY EXTENSION OFFICE"); // "Freid Office ..."
  });
  it("fills Add a car's LTO office the way the staff write ORIGIN", () => {
    expect(ltoOffice("MARIKINA DISTRICT OFFICE")).toBe("MARIKINA");
    expect(ltoOffice("TALISAY CITY EXTENSION OFFICE")).toBe("TALISAY");
    expect(ltoOffice("LAPU-LAPU CITY EXTENSION OFFICE")).toBe("LAPU-LAPU");
    expect(ltoOffice("LTO REGION 7 REGISTRATION UNIT")).toBe("REG7");
    expect(ltoOffice("")).toBe("");
  });
  it("reads NCR, also glued to its label or with its N lost in it (a real CR, 26 Dec 2026)", () => {
    for (const text of ["Field OfficeNCR", "Field Office NCR", "Field Office: NCR ....", "Field Office CR", "Field Office!CR"]) {
      const lines = edit(cr, "Field OfficeLTO REGION 7 REGISTRATION UNIT", { text });
      expect(readOrcr("cr", lines).values.fieldOffice, text).toBe("NCR");
      expect(scanToForm(replyOfLines(lines)!).values.mo_file, text).toBe("NCR");
    }
  });
  it("is never taken from the OR (where the car was last renewed), nor made up when the CR's is blank", () => {
    expect(readOrcr("or", or).values.fieldOffice).toBeUndefined();
    expect(scanToForm(replyOfLines(or)!).values.mo_file).toBeUndefined();
    expect(readOrcr("cr", edit(cr, "Field OfficeLTO REGION 7 REGISTRATION UNIT", { text: "Field Office" })).values.fieldOffice).toBeUndefined();
  });
});

it("reads an owner's address with brackets in it (GAK8375's CR: CEBU CITY (CAPITAL), 19 Dec 2026)", () => {
  const lines = (crLtms as OcrLine[]).map((l) => (l.text.startsWith("BLOCK 1 LOT 1") ? { ...l, text: "100, H CABANTAN ST, LUZ, CEBU CITY (CAPITAL), CEBU, 6000" } : l));
  const r = readOrcr("cr", lines);
  expect(r.values.ownerAddress).toBe("100, H CABANTAN ST, LUZ, CEBU CITY (CAPITAL), CEBU, 6000");
  expect(r.unsure).not.toContain("ownerAddress");
});

it("gives the OR's colour to Color:, though it is printed a little higher, near Fuel Type: (the positions of GAK8375's OR, 19 Dec 2026)", () => {
  const box = (text: string, x0: number, y0: number, x1: number, y1: number): OcrLine => ({ text, score: 1, x0, y0, x1, y1 });
  const lines = [
    box("Vehicle Type:", 182, 869, 303, 886), box("SPORTS UTILITY VEHICLE SUV", 326, 863, 560, 885),
    box("Fuel Type:", 212, 899, 303, 916), box("Diesel", 328, 893, 379, 909),
    box("Color:", 253, 928, 304, 943), box("SAMPLE PEARL WHITE", 327, 917, 505, 940),
  ];
  const words = ["VEHICLE TYPE", "FUEL TYPE", "COLOR"];
  expect(valueNear(lines, ["COLOR"], () => true, words)?.value).toBe("SAMPLE PEARL WHITE");
  expect(valueNear(lines, ["FUEL TYPE"], () => true, words)?.value).toBe("Diesel");
  expect(valueNear(lines, ["VEHICLE TYPE"], () => true, words)?.value).toBe("SPORTS UTILITY VEHICLE SUV");
});

describe("a checked OR/CR on Add a car (21 Dec 2026)", () => {
  it("fills the boxes below with what the person confirmed, not a bank that says none", async () => {
    const { addBoxesOf } = await import("@/lib/docs/ocr/car-fields");
    expect(addBoxesOf({ make: "TOYOTA", series: "VIOS 1.3 E", yearModel: "2019", ownerName: "DELA CRUZ, JUAN", validUntil: "2027-05-01", lender: "BDO", chassisNo: "MR2BT9F30K1234567", plate: "NKF4771" }))
      .toEqual({ make: "TOYOTA", model_variant: "VIOS 1.3 E", year_model: "2019", reg_owner_name: "DELA CRUZ, JUAN", or_expiry: "2027-05-01", encumbrance: "BDO" });
    expect(addBoxesOf({ lender: "N/A", color: " " })).toEqual({});
  });
});
