import { describe, expect, it } from "vitest";
import { sheetSections } from "@/lib/cars/sheet-view";
import { availabilityOf, EMPTY_FILTER, filterCars, forRole, parseMoney, parseSheetDate, sortCars, spareKeyState, summarize, type CarRow } from "@/lib/cars/model";

// five cars as Car Inventory shows them (once read from MAD's inventory tab; the sheet reader was removed on 7 Dec 2026)
const CARS: CarRow[] = [
  {"plate": "NKU8411", "plateDisplay": "NKU8411", "year": "2026", "brand": "SUZUKI", "make": "SPRESSO 1.0 AGS", "color": "GRAY", "mileage": "14T KMS", "trans": "AT", "fuel": "GAS", "bodyType": "HATCHBACK", "price": 519000, "originalPrice": 578000, "repriced": true, "target": 510000, "arrived": "2026-09-05", "daysInStock": 70, "remarks": "RESERVED - ELLA 11/10", "reservedFor": ["ELLA"], "reservedOn": "11/10", "encumbrance": "", "location": "", "repairStatus": "", "spareKey": "W/SPAREKEY", "orExp": "2029-01-01", "docsCode": "", "availability": "reserved", "sellable": false, "toCebu": false},
  {"plate": "NBU4875", "plateDisplay": "NBU4875", "year": "2017", "brand": "TOYOTA", "make": "WIGO E", "color": "RED", "mileage": "108T KMS", "trans": "MT", "fuel": "GAS", "bodyType": "HATCHBACK", "price": 238000, "originalPrice": 238000, "repriced": false, "target": 225000, "arrived": "2026-09-12", "daysInStock": 63, "remarks": "", "reservedFor": [], "reservedOn": null, "encumbrance": "", "location": "", "repairStatus": "", "spareKey": "", "orExp": "2027-05-01", "docsCode": "", "availability": "available", "sellable": true, "toCebu": false},
  {"plate": "ASA9497", "plateDisplay": "ASA9497", "year": "2015", "brand": "KIA", "make": "PICANTO EX", "color": "BLACK", "mileage": "68T KMS", "trans": "MT", "fuel": "GAS", "bodyType": "SEDAN", "price": 259000, "originalPrice": 259000, "repriced": false, "target": 250000, "arrived": "2026-10-10", "daysInStock": 35, "remarks": "", "reservedFor": [], "reservedOn": null, "encumbrance": "JACCS FINANCE - RELEASED", "location": "CLEMENTE", "repairStatus": "FOR REPAIR", "spareKey": "N/A", "orExp": null, "docsCode": "C", "availability": "repair", "sellable": false, "toCebu": false},
  {"plate": "NBM7701", "plateDisplay": "NBM7701", "year": "2019", "brand": "HONDA", "make": "CITY 1.5E", "color": "WHITE", "mileage": "40T KMS", "trans": "AT", "fuel": "GAS", "bodyType": "SEDAN", "price": 400000, "originalPrice": 400000, "repriced": false, "target": 390000, "arrived": "2026-10-24", "daysInStock": 21, "remarks": "SOLD - DAVID 3% 11/2", "reservedFor": ["DAVID"], "reservedOn": "11/2", "encumbrance": "", "location": "", "repairStatus": "", "spareKey": "", "orExp": null, "docsCode": "", "availability": "sold", "sellable": false, "toCebu": false},
  {"plate": "IAE5345", "plateDisplay": "IAE5345", "year": "2022", "brand": "MG", "make": "MG5", "color": "BLUE", "mileage": "20T KMS", "trans": "AT", "fuel": "GAS", "bodyType": "MANILA UNIT TO CEBU", "price": null, "originalPrice": null, "repriced": false, "target": null, "arrived": null, "daysInStock": null, "remarks": "", "reservedFor": [], "reservedOn": null, "encumbrance": "", "location": "", "repairStatus": "SELL AS IS", "spareKey": "", "orExp": null, "docsCode": "", "availability": "asis", "sellable": true, "toCebu": true},
];

describe("tidying the sheet's text", () => {
  it("reads money, however the sheet shows it", () => {
    expect(parseMoney("₱578,000")).toBe(578000);
    expect(parseMoney("588000.0")).toBe(588000);
    for (const bad of ["", "0", "N/A", "TBA", undefined]) expect(parseMoney(bad)).toBeNull();
  });
  it("reads the dates the sheet shows, and refuses what is not a date", () => {
    expect(parseSheetDate("9/5/26")).toBe("2026-09-05");
    expect(parseSheetDate("9/5/2026")).toBe("2026-09-05");
    expect(parseSheetDate("2026-09-05")).toBe("2026-09-05");
    expect(parseSheetDate("05/2027")).toBe("2027-05-01");
    for (const bad of ["not a date", "13/45/26", "06/012027", ""]) expect(parseSheetDate(bad)).toBeNull();
  });
  it("understands the spare key notes staff type", () => {
    for (const yes of ["W/SPAREKEY", "W/ SPARE KEY", "w/ sparekey"]) expect(spareKeyState(yes)).toBe("yes");
    for (const no of ["N/A", "NO SPAREKEY", "NO SPARE KEY", "NP SPAREKEY"]) expect(spareKeyState(no)).toBe("no");
    expect(spareKeyState("")).toBe("unknown");
  });
});

describe("what makes a car sellable", () => {
  it("reserved and sold come from the status note; repair from the repair status or a note that starts with FOR REPAIR", () => {
    expect(availabilityOf("RESERVED - ELLA 11/10", "")).toBe("reserved");
    expect(availabilityOf("SOLD - DAVID 3% 11/2", "")).toBe("sold");
    expect(availabilityOf("", "FOR REPAIR")).toBe("repair");
    expect(availabilityOf("FOR REPAIR - 48V BATTERY ARRIVED (11/7)", "")).toBe("repair");
    expect(availabilityOf("", "SELL AS IS")).toBe("asis");
    expect(availabilityOf("", "READY TO SELL")).toBe("available");
    expect(availabilityOf("", "")).toBe("available");
    expect(availabilityOf("RESERVED - ELLA 11/10", "FOR REPAIR")).toBe("reserved"); // a reservation comes first
  });
});

describe("the car list", () => {
  const cars = CARS;
  const by = (p: string) => cars.find((c) => c.plate === p)!;
  it("counts for the tiles", () => {
    expect(summarize(cars)).toMatchObject({ total: 4, sellable: 2, available: 1, asis: 1, reserved: 1, sold: 1, repair: 1 });
  });
  it("filters by words, status, brand, price, year and the sellable switch", () => {
    expect(filterCars(cars, { ...EMPTY_FILTER, q: "wigo red" }).map((c) => c.plate)).toEqual(["NBU4875"]);
    expect(filterCars(cars, { ...EMPTY_FILTER, q: "nbu 4875" }).map((c) => c.plate)).toEqual(["NBU4875"]);
    expect(filterCars(cars, { ...EMPTY_FILTER, availability: ["reserved", "repair"] }).map((c) => c.plate)).toEqual(["NKU8411", "ASA9497"]);
    expect(filterCars(cars, { ...EMPTY_FILTER, brands: ["KIA"] }).map((c) => c.plate)).toEqual(["ASA9497"]);
    expect(filterCars(cars, { ...EMPTY_FILTER, priceMax: 250000 }).map((c) => c.plate)).toEqual(["NBU4875"]);
    expect(filterCars(cars, { ...EMPTY_FILTER, yearMin: 2019 }).map((c) => c.plate).sort()).toEqual(["IAE5345", "NKU8411"].sort());
    expect(filterCars(cars, { ...EMPTY_FILTER, sellableOnly: true }).map((c) => c.plate)).toEqual(["NBU4875", "IAE5345"]);
    expect(filterCars(cars, { ...EMPTY_FILTER, spareKey: true }).map((c) => c.plate)).toEqual(["NKU8411"]);
    expect(filterCars(cars, { ...EMPTY_FILTER, bodyTypes: ["SEDAN"] }).map((c) => c.plate)).toEqual(["ASA9497"]);
    // sold cars are past records: hidden until the Sold tile is chosen or a word is typed
    expect(filterCars(cars, { ...EMPTY_FILTER, availability: ["sold"] }).map((c) => c.plate)).toEqual(["NBM7701"]);
    expect(filterCars(cars, { ...EMPTY_FILTER, q: "nbm7701" }).map((c) => c.plate)).toEqual(["NBM7701"]);
  });
  it("sorts, with cars that have no price or date last", () => {
    expect(sortCars(cars, "priceLow").map((c) => c.plate)).toEqual(["NBU4875", "ASA9497", "NBM7701", "NKU8411", "IAE5345"]);
    expect(sortCars(cars, "priceHigh").map((c) => c.plate)[0]).toBe("NKU8411");
    expect(sortCars(cars, "newest").map((c) => c.plate).at(-1)).toBe("IAE5345");
    expect(sortCars(cars, "oldest")[0].plate).toBe("NKU8411");
  });
  it("keeps the internal fields away from a role that must not see them", () => {
    const c = by("ASA9497");
    expect(forRole(c, "marketing")).toMatchObject({ target: null, encumbrance: "", orExp: null, docsCode: "" });
    expect(forRole(c, "buying")).toMatchObject({ target: null, encumbrance: "JACCS FINANCE - RELEASED", docsCode: "C" });
    expect(forRole(c, "admin")).toMatchObject({ target: 250000, encumbrance: "JACCS FINANCE - RELEASED" });
    expect(forRole(c, "sales").target).toBe(250000); // Sales change the price list, so they see all of it
    expect(forRole(c, "marketing").price).toBe(259000); // the quoted price is for everyone
  });
});

describe("the Sheet view", () => {
  it("groups the cars like PRICELIST, newest year first, whatever way the body type is written", () => {
    const car = (plate: string, bodyType: string, year: string, brand = "TOYOTA") => ({ ...CARS[0], plate, bodyType, year, brand });
    const got = sheetSections([car("A", "VAN", "2020"), car("B", "HATCHBACK", "2015"), car("C", "Sedan/Hatchback", "2021"), car("D", "", "2020"), car("E", "SUV", "2020"), car("F", "CROSSOVER & SUV", "2020", "HONDA"), car("G", "PICK UP", "2019"), car("H", "MANILA UNIT TO CEBU", "2019")]);
    expect(got.map((s) => [s.name, s.cars.map((c) => c.plate).join("")])).toEqual([["SEDAN/HATCHBACK", "CB"], ["CROSSOVER & SUV", "FE"], ["PICK-UP", "G"], ["VAN", "A"], ["MANILA UNIT TO CEBU", "H"], ["NO BODY TYPE", "D"]]);
  });
});
