import { describe, expect, it } from "vitest";
import { firstPriceCells, inThousands, newUnitRow, NEW_UNIT_COLUMNS, nextEmptyRow, originOf, priceListRow, priceListSlot, PRICELIST_SECTION, remarksRow, sheetCars, sheetUnits, unpricedRows } from "@/lib/pricelist/sheet-rows";
import type { CarRow } from "@/lib/cars/model";

const HEAD = ["", "YM", "MAKE", "COLOR", "MILEAGE", "TRANS", "PRICE", "CONDUCTION", "PLATE #", "TARGET", "SALE", "ORIGIN", "Date arrived", "", "LOCATION"];
//            A    B     C                      D        E        F     G       H   I          J      K      L            M             N                        O
const rows = [
  HEAD,
  ["", "SEDAN/HATCHBACK", "", "", "", "", "", "", "", "", "", "", "", "", "12/3/2026"],
  ["1", "26", "MG 5 CORE ", "BLACK", "2TKM", "AT", "490", "", "GBO7602", "", "", "", "11/8/2026", "", "SRP"],
  ["0", "22", "NISSAN NAVARA VL 4X4", "", "56TKM", "AT", "1,150", "", "NEX8620", "", "", "", "10/01/2026", "RESERVED - ALPHIE 10/12", "KM"],
  ["C R O S S O V E R      &      S U V"],
  ["0", "25", "TOYOTA RAIZE 1.2L G", "GRAY", "26TKM", "AT", "819", "", "GBJ6352", "", "", "1ST/MANDAUE", "10/02/2026", "POSTED FOR REPAIR 10/24", "RICOS"],
  ["1", "23", "MITSUBISHI XPANDER GLX", "GRAY", "29TKM", "AT", "798", "", "GBA6117", "", "775", "", "10/04/20206", "", "RICOS"],
  ["", "", "VAN"],
  ["1", "26", "TOYOTA TAMARAW FX", "WHITE", "13TKMS", "MT", "899", "", "", "", "", "", "09/02/2026", "", "KM"], // no plate here...
  ["1", "26", "TOYOTA LITEACE", "WHITE", "8TKM", "MT", "600", "ZAF 8775", "", "", "", "", "10/02/2026", "", "KM"], // ...or only the conduction
  ["109"],
  ["", "", "AT GOLD ACES, WE HELP MAKE YOUR DREAM CAR A REALITY."],
];

const own = (o: Partial<CarRow>): CarRow => ({ plate: "X", plateDisplay: "X", year: "", brand: "", make: "", color: "", mileage: "", trans: "", fuel: "", bodyType: "", price: null, originalPrice: null, repriced: false, target: null, arrived: null, daysInStock: null, remarks: "", reservedFor: [], reservedOn: null, encumbrance: "", location: "", repairStatus: "", spareKey: "", orExp: null, docsCode: "", availability: "available", sellable: true, toCebu: false, ...o });

describe("Car Inventory from the PRICELIST tab", () => {
  const cars = sheetCars(rows, "2026-12-15", [
    own({ plate: "GBO7602", fuel: "GAS", encumbrance: "BPI", orExp: "2027-05-01", unitId: "u1", price: 1, location: "OLD" }),
    own({ plate: "OLD1234", availability: "sold" }),
    own({ plate: "GONE999", availability: "available" }),
  ]);
  const by = (p: string) => cars.find((c) => c.plate === p)!;

  it("reads each car under its body-type heading, prices in thousands, the plate or else the conduction", () => {
    expect(cars.filter((c) => c.availability !== "sold").map((c) => [c.plate, c.bodyType])).toEqual([["GBO7602", "SEDAN/HATCHBACK"], ["NEX8620", "SEDAN/HATCHBACK"], ["GBJ6352", "CROSSOVER & SUV"], ["GBA6117", "CROSSOVER & SUV"], ["ZAF8775", "VAN"]]);
    expect(by("GBO7602")).toMatchObject({ year: "2026", brand: "MG", make: "5 CORE", mileage: "2,000 KM", price: 490000, location: "SRP", arrived: "2026-11-08", daysInStock: 37, availability: "available", sellable: true });
  });
  it("the sheet wins; the app adds only what the sheet does not hold", () => {
    expect(by("GBO7602")).toMatchObject({ price: 490000, location: "SRP", fuel: "GAS", encumbrance: "BPI", orExp: "2027-05-01", unitId: "u1" });
  });
  it("reserved from the remarks; not ready (A = 0) and not reserved is being worked on", () => {
    expect(by("NEX8620")).toMatchObject({ availability: "reserved", reservedFor: ["ALPHIE"], sellable: false });
    expect(by("GBJ6352")).toMatchObject({ availability: "repair", sellable: false, remarks: "POSTED FOR REPAIR 10/24" });
  });
  it("a lower SALE price is the price quoted; a date that is not clear is left out", () => {
    expect(by("GBA6117")).toMatchObject({ price: 775000, originalPrice: 798000, repriced: true, arrived: null });
  });
  it("keeps the app's sold cars for reference, and drops the app's cars that are not on the sheet", () => {
    expect(by("OLD1234")?.availability).toBe("sold");
    expect(cars.some((c) => c.plate === "GONE999")).toBe(false);
  });
  it("refuses a tab whose columns moved", () => {
    expect(() => sheetCars([["", "YM", "COLOR"]], "2026-12-15", [])).toThrow(/columns moved/);
  });
});

describe("a car from Add a car as a row of the new units tab", () => {
  const fields = { arrival_date: "2026-12-15", year_model: "18", make: "ISUZU", model_variant: "MUX 4X2 LS 3.0", color: "WHITE", mileage: "71,400 KM", trans: "CVT", cs_no: null, fuel: "DIESEL", reg_owner_name: "JUAN DELA CRUZ", encumbrance: "BPI FAMILY SAVINGS BANK", spare_key: "W/SPAREKEY" };
  it("fills A to N in the sheet's own words, ORIGIN from the owner order and office, never column O", () => {
    const row = newUnitRow("gax 2176", { ...fields, owner_no: 1, mo_file: "Cebu" });
    expect(row).toHaveLength(NEW_UNIT_COLUMNS);
    expect(row).toEqual(["12/15/2026", "1", "18", "ISUZU MUX 4X2 LS 3.0", "WHITE", "71", "AT", "", "GAX2176", "DIESEL", "1ST/CEBU", "JUAN DELA CRUZ", "BPI FAMILY SAVINGS BANK", "yes"]);
    expect(newUnitRow("GAX2176", fields)[10]).toBe(""); // no owner order or office: left for the staff
  });
  it("writes the fuel as the tab's dropdown says it", () => {
    expect(newUnitRow("GAX2176", { ...fields, fuel: "GAS - HYBRID" })[9]).toBe("HYBRID");
    expect(newUnitRow("GAX2176", { ...fields, fuel: "ELECTRIC" })[9]).toBe("EV");
    expect(originOf(2, "")).toBe("2ND");
    expect(originOf(null, "mandaue")).toBe("MANDAUE");
  });
  it("goes under the last row with anything in A to N, never into a blank row between weeks", () => {
    const tab = [[], ["Date Arrived"], ["DECEMBER 07 - DECEMBER 13, 2026"], ["12/08/2026", "1"], [], ["DECEMBER 14 - DECEMBER 19, 2026"], ["12/14/2026", "1"], ["", "", "", "", "", "", "", "", "", "", "", "", "", "", "COMPLETE"], []];
    expect(nextEmptyRow(tab)).toBe(8); // column O alone (the sheet's formula) does not count
    expect(nextEmptyRow([...tab.slice(0, 7), ["DECEMBER 21 - DECEMBER 27, 2026"]])).toBe(9); // a new week heading typed by the staff: the car goes under it
  });
  it("never sends a formula", () => {
    expect(newUnitRow("GAX2176", { ...fields, reg_owner_name: "=IMPORTRANGE(\"x\")" })[11]).toBe("'=IMPORTRANGE(\"x\")");
  });
});

describe("The new units row, sent by itself once the OR and CR are checked", () => {
  it("is ready only with a checked OR/CR, none waiting and no warning left", async () => {
    const { sheetBlocker } = await import("@/lib/pricelist/sheet-rows");
    const ok = { checked: true, waiting: false };
    expect(sheetBlocker([])).toMatch(/Add the car's OR and CR/);
    expect(sheetBlocker([ok, { ...ok, checked: false, waiting: true }])).toMatch(/waiting/);
    expect(sheetBlocker([{ ...ok, checked: false }])).toMatch(/Check the OR or CR/);
    expect(sheetBlocker([ok, { ...ok, checked: false }])).toBeNull();
  });
});

describe("the cars of the new units tab, for Car documents and Add a car", () => {
  const tab = [
    [], ["Date Arrived", "Units", "YM", "MAKE", "COLOR", "ODO", "TRANS", "CONDUCTION", "PLATE #", "FUEL", "ORIGIN", "OWNER", "REMARKS", "w/ spare key", "COMPLETE DOCS?"],
    ["DECEMBER 14 - DECEMBER 19, 2026"],
    ["12/14/2026", "1", "21", "NISSAN ALMERA 1.5L E", "ALPINE WHITE", "60", "AT", "", "GAT8824", "GAS", "1ST/BALAMBAN", "Annalie Bernadette B Esteves", "", "yes"],
    ["12/14/2026", "1", "17", "MERCEDES-BENZ V-CLASS V220D", "OBSIDIAN BLACK", "", "AT", "", "NCZ 6781", "HYBRID", "2ND/NCR", "Imelda-Maddock", "BPI", ""],
  ];
  it("reads each car with its row, skipping the header and the week headings", () => {
    const units = sheetUnits(tab);
    expect(units.map((u) => [u.row, u.plate])).toEqual([[4, "GAT8824"], [5, "NCZ6781"]]);
    expect(units[0].details).toEqual({ arrival_date: "2026-12-14", year_model: "21", make: "NISSAN", model_variant: "ALMERA 1.5L E", color: "ALPINE WHITE", mileage: "60000", trans: "AT", fuel: "GAS", owner_no: "1", mo_file: "BALAMBAN", reg_owner_name: "ANNALIE BERNADETTE B ESTEVES", spare_key: "W/SPAREKEY" });
    expect(units[1].details).toMatchObject({ make: "MERCEDES-BENZ", fuel: "GAS - HYBRID", owner_no: "2", mo_file: "NCR" });
    expect(units[1].details.mileage).toBeUndefined();
    expect(units[1].remarks).toBe("BPI");
  });
});

describe("New cars to price from PRICELIST, and the one cell a first price goes into", () => {
  const H = ["", "YM", "MAKE", "COLOR", "MILEAGE", "TRANS", "PRICE", "CONDUCTION", "PLATE #", "TARGET", "SALE", "ORIGIN", "Date arrived", "", "LOCATION"];
  const tab = [
    H,
    ["", "SEDAN/HATCHBACK"],
    ["1", "26", "MG 5 CORE", "BLACK", "2TKM", "AT", "490", "", "GBO7602", "", "", "", "11/8/2026", "", "SRP"], // priced
    ["1", "21", "NISSAN ALMERA 1.5L E", "WHITE", "60TKM", "AT", "", "", "GAT8824", "", "", "", "12/14/2026", "", "KM"], // no price
    ["1", "22", "TOYOTA VIOS", "RED", "", "AT", "", "", "ABN6532", "", "450", "", "", "", ""], // a SALE price counts as priced
    ["0", "20", "HONDA CITY", "GRAY", "", "AT", "", "", "SLD1234", "", "", "", "", "SOLD - ANA 12/1", ""], // sold
    ["1", "24", "TOYOTA WIGO", "GRAY", "", "AT", "", "", "GBA4684", "700", "", "", "", "", ""], // no price, TARGET already there
  ];
  it("lists only the rows with no PRICE and no SALE, sold ones left out", () => {
    expect(unpricedRows(tab).map((r) => [r.row, r.plate])).toEqual([[4, "GAT8824"], [7, "GBA4684"]]);
    expect(unpricedRows(tab)[0]).toMatchObject({ year: "21", name: "NISSAN ALMERA 1.5L E", arrived: "2026-12-14" });
  });
  it("targets that plate's own row, and leaves a TARGET that already has a value", () => {
    expect(firstPriceCells(tab, "gat 8824")).toEqual({ row: 4, targetFree: true });
    expect(firstPriceCells(tab, "GBA4684")).toEqual({ row: 7, targetFree: false });
  });
  it("refuses a priced car, a missing or doubled plate, and moved columns", () => {
    expect(() => firstPriceCells(tab, "GBO7602")).toThrow(/already has a price.*row 3/);
    expect(() => firstPriceCells(tab, "ABN6532")).toThrow(/already has a price/);
    expect(() => firstPriceCells(tab, "ZZZ9999")).toThrow(/not on PRICELIST/);
    expect(() => firstPriceCells([...tab, ["1", "21", "NISSAN ALMERA", "", "", "", "", "", "GAT8824"]], "GAT8824")).toThrow(/2 times \(rows 4, 8\)/);
    expect(() => firstPriceCells([H.map((h, i) => (i === 6 ? "SRP" : h)), ...tab.slice(1)], "GAT8824")).toThrow(/columns moved/);
  });
  it("writes pesos in thousands, as the sheet does", () => {
    expect(inThousands(458000)).toBe("458");
    expect(inThousands(1150500)).toBe("1150.5");
  });
});

describe("the mirror: the new units tab is the truth for its own columns", () => {
  it("brings the stock facts in line, but a difference in how a value is written is no change", async () => {
    const { mirrorPatch } = await import("@/lib/pricelist/sheet-rows");
    const app = { arrival_date: "2026-03-12", make: "TOYOTA", mileage: "71,400 KM", trans: "CVT", fuel: "GAS - HYBRID", owner_no: 2, cs_no: "", mo_file: null, spare_key: null };
    expect(mirrorPatch(app, { arrival_date: "2026-12-04", make: "TOYOTA", mileage: "71000", trans: "AT", fuel: "GAS - HYBRID", owner_no: "2", mo_file: "CEBU", spare_key: "W/SPAREKEY" }))
      .toEqual({ arrival_date: "2026-12-04", mo_file: "CEBU", spare_key: "W/SPAREKEY" });
    expect(mirrorPatch({ mileage: "12,000 KM", trans: "MT", owner_no: null }, { mileage: "62000", trans: "AT", owner_no: "1" })).toEqual({ mileage: "62,000 KM", trans: "AT", owner_no: 1 });
  });
  it("changes nothing for a blank cell on the sheet", async () => {
    const { mirrorPatch } = await import("@/lib/pricelist/sheet-rows");
    expect(mirrorPatch({ fuel: "GAS", mileage: "40,000 KM", color: "RED" }, {})).toEqual({});
  });
  it("only fills the papers' wording (make, color, year, registered owner), and lists the differences as a warning", async () => {
    const { mirrorPatch, sheetDifferences } = await import("@/lib/pricelist/sheet-rows");
    const app = { model_variant: "COROLLA ALTIS V 1.6L", color: "BLACK", year_model: "", reg_owner_name: null };
    const sheet = { model_variant: "COROLLA 1.6 V", color: "DIAMOND BLACK", year_model: "16", reg_owner_name: "Deborrah Cua" };
    expect(mirrorPatch(app, sheet)).toEqual({ year_model: "16", reg_owner_name: "DEBORRAH CUA" });
    expect(sheetDifferences(app, sheet)).toEqual([["Make", "COROLLA ALTIS V 1.6L", "COROLLA 1.6 V"], ["Color", "BLACK", "DIAMOND BLACK"]]);
  });
  it("reads ODO in thousands, unless the cell says KM", async () => {
    const head = [[], ["Date Arrived", "Units", "YM", "MAKE", "COLOR", "ODO", "TRANS", "CONDUCTION", "PLATE #"]];
    const u = sheetUnits([...head, ["11/16/2026", "1", "26", "BYD SEALION 5", "GREY", "600KMS", "AT", "", "NPX2675"], ["12/11/2026", "1", "20", "HYUNDAI REINA", "BLUE", "62", "MT", "", "GAN5975"]]);
    expect(u.map((x) => x.details.mileage)).toEqual(["600", "62000"]);
  });
  it("warns about a cell out of the tab's format and does not take its value", () => {
    const head = [[], ["Date Arrived", "Units", "YM", "MAKE", "COLOR", "ODO", "TRANS", "CONDUCTION", "PLATE #", "FUEL", "ORIGIN", "OWNER", "REMARKS", "w/ spare key"]];
    const [u] = sheetUnits([...head, ["12/4/2026", "1", "19", "TOYOTA VIOS", "RED", "62000", "automatic", "", "ABC1234", "GAS", "1STMANDAUE", "ANA", "", "UES"]]);
    expect(u.problems.map((p) => `${p.cell} ${p.heading}`)).toEqual(["F3 ODO", "G3 TRANS", "K3 ORIGIN", "N3 w/ spare key"]);
    expect(u.problems[0].expected).toMatch(/thousands/);
    expect(u.details).toMatchObject({ arrival_date: "2026-12-04", year_model: "19", fuel: "GAS" });
    for (const k of ["mileage", "trans", "owner_no", "mo_file", "spare_key"]) expect(u.details[k]).toBeUndefined();
    const [ok] = sheetUnits([...head, ["12/4/2026", "1", "19", "TOYOTA VIOS", "RED", "62", "AT", "", "ABC1234", "DIESEL", "2ND/CEBU", "ANA", "", "YES - NAA SA MAIN KEY"]]);
    expect(ok.problems).toEqual([]);
    // the owner order alone, as the app writes it when the LTO office is not known (GAK8375, 19 Dec 2026)
    const [alone] = sheetUnits([...head, ["12/19/2026", "1", "23", "NISSAN TERRA 2.5 SPORT", "WHITE", "20", "AT", "", "GAK8375", "DIESEL", "2ND", "ANA", "", "yes"]]);
    expect(alone.problems).toEqual([]);
    expect(alone.details).toMatchObject({ owner_no: "2" });
    expect(alone.details.mo_file).toBeUndefined();
  });
});

describe("the app follows the NEW UNITS tabs by itself", () => {
  it("finds the year tabs from 2026 on, by their name", async () => {
    const { yearTabs } = await import("@/lib/pricelist/sheet-rows");
    expect(yearTabs(["PRICELIST", "2026 NEW UNITS", "2025 NEW UNITS", "Sheet25", "2027 new units ", "2026 REPAIR UNITS UPDATE"]))
      .toEqual([{ tab: "2026 NEW UNITS", year: 2026 }, { tab: "2027 new units ", year: 2027 }]);
  });
  it("writes a new car to this year's tab; a tab made early for next year waits for its year", async () => {
    const { writeTabOf } = await import("@/lib/pricelist/sheet-rows");
    const tabs = [{ tab: "2026 NEW UNITS", year: 2026 }, { tab: "2027 NEW UNITS", year: 2027 }];
    expect(writeTabOf(tabs, 2026)).toBe("2026 NEW UNITS");
    expect(writeTabOf(tabs, 2027)).toBe("2027 NEW UNITS");
    expect(writeTabOf(tabs.slice(0, 1), 2027)).toBe("2026 NEW UNITS"); // January, before the new tab is made
    expect(writeTabOf(tabs.slice(1), 2026)).toBeNull();
  });
  it("reads only a tab with the NEW UNITS header", async () => {
    const { layoutOk } = await import("@/lib/pricelist/sheet-rows");
    expect(layoutOk([[], ["Date Arrived", "Units", "YM", "MAKE", "COLOR", "ODO", "TRANS", "CONDUCTION", "PLATE #"]])).toBe(true);
    expect(layoutOk([["", "YM", "MAKE", "COLOR", "MILEAGE", "TRANS", "PRICE", "CONDUCTION", "PLATE #"]])).toBe(false); // PRICELIST's
  });

  const head = [[], ["Date Arrived", "Units", "YM", "MAKE", "COLOR", "ODO", "TRANS", "CONDUCTION", "PLATE #"]];
  const car = (plate: string) => ["12/4/2026", "1", "19", "TOYOTA VIOS", "RED", "62", "AT", "", plate];
  const app = (plate: string, o: Partial<{ sold: boolean; madeBySheet: boolean; hasWork: boolean }> = {}) => ({ id: `id-${plate}`, plate, sold: false, madeBySheet: false, hasWork: false, ...o });

  it("skips a row the staff marked DUPLICATE ENTRY and reads a 1-digit year as 08", async () => {
    const { sheetUnits } = await import("@/lib/pricelist/sheet-rows");
    const dup = [...car("YKG410")]; dup[11] = "DUPLICATE ENTRY";
    const one = [...car("ABC1234")]; one[2] = "8";
    expect(sheetUnits([...head, dup, one]).map((u) => [u.plate, u.details.year_model])).toEqual([["ABC1234", "08"]]);
  });
  it("skips a row the staff marked UNIT NOT BOUGHT-NA INPUT", async () => {
    const { sheetUnits } = await import("@/lib/pricelist/sheet-rows");
    const gone = [...car("GAI2078")]; gone[12] = "UNIT NOT BOUGHT-NA INPUT";
    expect(sheetUnits([...head, gone, car("ABC1234")]).map((u) => u.plate)).toEqual(["ABC1234"]);
  });
  it("makes the cars on a tab that are not in the app and not SOLD, one an Admin cleared too", async () => {
    const { planSheetCars } = await import("@/lib/pricelist/sheet-rows");
    const units = sheetUnits([...head, car("AAA1111"), car("BBB2222"), car("CCC3333"), car("DDD4444")], "2026 NEW UNITS");
    const p = planSheetCars(units, new Set(["BBB2222"]), [app("CCC3333")], new Set());
    expect(p.create.map((u) => u.plate)).toEqual(["AAA1111", "DDD4444"]);
    expect(p.create[0]).toMatchObject({ tab: "2026 NEW UNITS", row: 3 });
    expect(p.remove).toEqual([]);
  });
  it("removes a car it made itself with nothing on it when its row goes or it is SOLD; never a car with papers or one a person added", async () => {
    const { planSheetCars } = await import("@/lib/pricelist/sheet-rows");
    const units = sheetUnits([...head, car("SOLD111")], "2026 NEW UNITS");
    const p = planSheetCars(units, new Set(["SOLD111"]), [
      app("TYPO111", { madeBySheet: true }), app("SOLD111", { madeBySheet: true }), app("PAPR111", { madeBySheet: true, hasWork: true }), app("HAND111"), app("GONE111", { sold: true }),
    ], new Set());
    expect(p.remove.map((a) => a.plate)).toEqual(["TYPO111", "SOLD111"]);
    expect(p.orphans.map((a) => a.plate)).toEqual(["PAPR111", "HAND111"]); // still in stock, on no tab: for a person
  });
  it("a car that arrived from 17 Dec 2026 on is made and kept even when it is already SOLD, so its papers can be added", async () => {
    const { planSheetCars } = await import("@/lib/pricelist/sheet-rows");
    const on = (plate: string, date: string) => { const r = [...car(plate)]; r[0] = date; return r; };
    const units = sheetUnits([...head, on("OLD1111", "12/16/2026"), on("NEW1111", "12/17/2026"), on("OLD2222", "12/16/2026"), on("NEW2222", "12/22/2026")], "2026 NEW UNITS");
    const p = planSheetCars(units, new Set(["OLD1111", "NEW1111", "OLD2222", "NEW2222", "GONE111"]), [app("OLD2222", { madeBySheet: true }), app("NEW2222", { madeBySheet: true }), app("GONE111", { madeBySheet: true })], new Set());
    expect(p.create.map((u) => u.plate)).toEqual(["NEW1111"]);
    expect(p.remove.map((a) => a.plate)).toEqual(["OLD2222", "GONE111"]);
  });
  it("keeps a car it made that is only on PRICELIST, until that row goes too or it is SOLD", async () => {
    const { planSheetCars } = await import("@/lib/pricelist/sheet-rows");
    const made = [app("LIST111", { madeBySheet: true }), app("LIST222", { madeBySheet: true })];
    expect(planSheetCars([], new Set(["LIST222"]), made, new Set(["LIST111", "LIST222"])).remove.map((a) => a.plate)).toEqual(["LIST222"]);
    expect(planSheetCars([], new Set(), made, new Set()).remove).toHaveLength(2);
  });
  it("reads a car's details from its PRICELIST row", async () => {
    const { priceListDetails } = await import("@/lib/pricelist/sheet-rows");
    const row = ["1", "19", "TOYOTA VIOS 1.3 E", "Red", "62TKM", "AT", "490", "", "ABC 1234", "", "", "2ND/CEBU", "12/4/2026", "RESERVED - X 12/5"];
    expect(priceListDetails([["", "YM", "MAKE"], row], "abc-1234")).toEqual({ arrival_date: "2026-12-04", year_model: "19", make: "TOYOTA", model_variant: "VIOS 1.3 E", color: "RED", mileage: "62000", trans: "AT", owner_no: "2", mo_file: "CEBU" });
    expect(priceListDetails([["", "YM", "MAKE"], row], "XYZ9999")).toBeNull();
  });
  it("a car on an older NEW UNITS tab (2025) is on a tab: not listed as on no tab, never removed, and not made from there", async () => {
    const { planSheetCars } = await import("@/lib/pricelist/sheet-rows");
    const p = planSheetCars([], new Set(), [app("GAI6920"), app("OLD1111", { madeBySheet: true }), app("HAND111")], new Set(), new Set(["GAI6920", "OLD1111", "NEW2025"]));
    expect(p.orphans.map((a) => a.plate)).toEqual(["HAND111"]);
    expect(p.remove).toEqual([]);
    expect(p.create).toEqual([]);
  });
  it("tells the older new units tabs (before 2026) from the ones the app follows", async () => {
    const { olderYearTabs, yearTabs } = await import("@/lib/pricelist/sheet-rows");
    const titles = ["PRICELIST", "2025 NEW UNITS", "2024 NEW UNITS", "2026 NEW UNITS", "Instructions"];
    expect(olderYearTabs(titles)).toEqual(["2024 NEW UNITS", "2025 NEW UNITS"]);
    expect(yearTabs(titles).map((t) => t.tab)).toEqual(["2026 NEW UNITS"]);
  });
  it("makes none when too many would come at once", async () => {
    const { planSheetCars, MAX_NEW_CARS } = await import("@/lib/pricelist/sheet-rows");
    const many = sheetUnits([...head, ...Array.from({ length: MAX_NEW_CARS + 1 }, (_, i) => car(`ZZZ${String(1000 + i)}`))], "2027 NEW UNITS");
    expect(planSheetCars(many, new Set(), [], new Set())).toMatchObject({ create: [], blocked: MAX_NEW_CARS + 1 });
    expect(planSheetCars(many.slice(1), new Set(), [], new Set()).create).toHaveLength(MAX_NEW_CARS);
  });
  it("follows the newest tab when a plate is on two years", async () => {
    const { planSheetCars } = await import("@/lib/pricelist/sheet-rows");
    const units = [...sheetUnits([...head, car("AAA1111")], "2026 NEW UNITS"), ...sheetUnits([...head, car("AAA1111")], "2027 NEW UNITS")];
    expect(planSheetCars(units, new Set(), [], new Set()).create.map((u) => u.tab)).toEqual(["2027 NEW UNITS"]);
  });
});

describe("column P, DOCS CHECK (17 Dec 2026)", () => {
  const head = [[], ["Date Arrived", "Units", "YM", "MAKE", "COLOR", "ODO", "TRANS", "CONDUCTION", "PLATE #", "FUEL", "ORIGIN", "OWNER", "REMARKS", "w/ spare key", "COMPLETE DOCS?", "DOCS CHECK"]];
  const row = (date: string, plate: string, p = "") => [date, "1", "19", "TOYOTA VIOS", "RED", "62", "AT", "", plate, "GAS", "", "", "", "", "", p];
  it("reads the docs officer's value from column P", async () => {
    const { sheetUnits } = await import("@/lib/pricelist/sheet-rows");
    expect(sheetUnits([...head, row("12/17/2026", "AAA1111", "validated ")]).map((u) => u.docsCheck)).toEqual(["VALIDATED"]);
    expect(sheetUnits([...head, row("12/17/2026", "AAA1111").slice(0, 9)]).map((u) => u.docsCheck)).toEqual([""]);
  });
  it("knows a tab whose P has a header", async () => {
    const { docsHeader, layoutOk } = await import("@/lib/pricelist/sheet-rows");
    expect(docsHeader(head)).toBe(true);
    expect(docsHeader([[], head[1].slice(0, 15)])).toBe(false);
    expect(layoutOk(head)).toBe(true);
  });
  it("marks FOR CHECKING only new rows (from 17 Dec 2026) with P blank, on a tab with the header, not SOLD", async () => {
    const { forChecking, sheetUnits } = await import("@/lib/pricelist/sheet-rows");
    const units = sheetUnits([...head, row("12/17/2026", "AAA1111"), row("12/16/2026", "BBB2222"), row("12/18/2026", "CCC3333", "VALIDATED"), row("12/18/2026", "DDD4444", "TO FIX"), row("12/18/2026", "EEE5555"), row("", "FFF6666")], "2026 NEW UNITS");
    const sold = new Map([["EEE5555", "SOLD"]]);
    expect(forChecking(units, new Set(["2026 NEW UNITS"]), sold).map((u) => u.plate)).toEqual(["AAA1111"]);
    expect(forChecking(units, new Set(), sold)).toEqual([]);
  });
});

describe("To move to PRICELIST (17 Dec 2026)", () => {
  const head = [[], ["Date Arrived", "Units", "YM", "MAKE", "COLOR", "ODO", "TRANS", "CONDUCTION", "PLATE #"]];
  const row = (date: string, plate: string) => [date, "1", "19", "TOYOTA VIOS", "RED", "62", "AT", "", plate];
  it("lists every unsold, unreserved unit not on PRICELIST, verified or not, newest first (a reserved unit may or may not be on PRICELIST: never asked for)", async () => {
    const { sheetUnits, toMove } = await import("@/lib/pricelist/sheet-rows");
    const units = sheetUnits([...head, row("12/1/2026", "AAA1111"), row("12/2/2026", "BBB2222"), row("12/3/2026", "CCC3333"), row("12/4/2026", "DDD4444"), row("12/5/2026", "AAA1111")], "2026 NEW UNITS");
    const sold = new Map([["BBB2222", "SOLD"], ["DDD4444", "RESERVATION"]]);
    const list = toMove(units, sold, new Set(["CCC3333"]));
    expect(list.map((u) => [u.plate, u.row])).toEqual([["AAA1111", 7]]);
  });
  it("leaves out a unit marked TRANSFERRED that is not on PRICELIST (it left without a sale)", async () => {
    const { sheetUnits, toMove } = await import("@/lib/pricelist/sheet-rows");
    const p = (date: string, plate: string, mark: string) => [...row(date, plate), "GAS", "", "", "", "", "", mark];
    const units = sheetUnits([...head, p("12/1/2026", "GAI2078", "TRANSFERRED"), p("12/2/2026", "AAA1111", "VALIDATED")], "2026 NEW UNITS");
    expect(toMove(units, new Map(), new Set()).map((u) => u.plate)).toEqual(["AAA1111"]);
  });
});

describe("the status box writes PRICELIST's REMARKS", () => {
  const head = ["", "", "", "", "", "", "PRICE", "", "PLATE #", "TARGET", "SALE", "", "", "REMARKS", "LOCATION"];
  const row = (plate: string, remarks = "") => ["", "", "", "", "", "", "458", "", plate, "", "", "", "", remarks, ""];
  it("finds the one row of the plate", () => {
    expect(remarksRow([head, row("NKF4771"), row("ABC 123", "RESERVED - MAFI 12/19")], "ABC123")).toBe(3);
  });
  it("refuses when the columns moved, the plate is missing or twice", () => {
    expect(() => remarksRow([["PLATE"], row("NKF4771")], "NKF4771")).toThrow(/columns moved/);
    expect(() => remarksRow([head, row("NKF4771")], "ZZZ999")).toThrow(/not on PRICELIST/);
    expect(() => remarksRow([head, row("NKF4771"), row("NKF 4771")], "NKF4771")).toThrow(/2 times/);
  });
});

describe("Add a car's car onto PRICELIST (22 Dec 2026)", () => {
  const H = ["", "YM", "MAKE", "COLOR", "MILEAGE", "TRANS", "PRICE", "CONDUCTION", "PLATE #", "TARGET", "SALE", "ORIGIN", "Date arrived", "", "LOCATION"];
  const car = (ym: string, make: string, plate: string) => ["1", ym, make, "WHITE", "20TKM", "AT", "500", "", plate, "", "", "", "12/01/2026", ""];
  const sheet = [
    H,
    ["", "SEDAN/HATCHBACK", "", "", "", "", "", "", "", "", "", "", "", "", "12/19"],
    car("26", "MG 5 CORE", "AAA1001"), car("25", "MITSUBISHI MIRAGE", "AAA1002"), car("25", "TOYOTA VIOS", "AAA1003"), car("21", "TOYOTA VIOS", "AAA1004"),
    ["", "PICK-UP"], car("24", "FORD RANGER", "AAA2001"),
    ["", "C R O S S O V E R      &      S U V"], car("26", "BYD SEALION", "AAA3001"),
    ["", "", "VAN"], car("26", "TOYOTA TAMARAW", "AAA4001"),
    ["118"],
  ];
  it("goes in its section by year model, newest first, then A to Z by make", () => {
    expect(priceListSlot(sheet, PRICELIST_SECTION.HATCHBACK, "2025", "HONDA CITY")).toBe(4); // before the 25 Mitsubishi
    expect(priceListSlot(sheet, "SEDAN/HATCHBACK", "25", "TOYOTA WIGO")).toBe(6); // after the 25 Toyota Vios
    expect(priceListSlot(sheet, "SEDAN/HATCHBACK", "2027", "KIA")).toBe(3); // the first of its section
    expect(priceListSlot(sheet, "SEDAN/HATCHBACK", "15", "HONDA JAZZ")).toBe(7); // under the section's last car
    expect(priceListSlot(sheet, PRICELIST_SECTION.SUV, "22", "MG ZS")).toBe(11); // the spaced heading
    expect(priceListSlot(sheet, PRICELIST_SECTION.VAN, "17", "NISSAN URVAN")).toBe(13); // the heading in C, above the count row
    expect(priceListSlot(sheet, "TRUCK", "22", "ISUZU")).toBeNull();
  });
  it("is the car as the tab writes it, price and remarks left blank", () => {
    expect(priceListRow("gnv 8341", { year_model: "2026", make: "GEELY", model_variant: "EX5 EM-i PRO", color: "GRAY", mileage: "3,000 KM", trans: "CVT", cs_no: "", owner_no: 1, mo_file: "REG7", arrival_date: "2026-10-27" }))
      .toEqual(["1", "26", "GEELY EX5 EM-i PRO", "GRAY", "3TKM", "AT", "", "", "GNV8341", "", "", "1ST/REG7", "10/27/2026", ""]);
  });
});
