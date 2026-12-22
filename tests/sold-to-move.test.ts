import { describe, expect, it } from "vitest";
import { earlierRound, latestArrivals, saleOf, soldSince, soldToMove, type SoldReport } from "@/lib/sold/to-move";

const report = (plate: string, over: Partial<SoldReport> = {}): SoldReport => ({ id: `r-${plate}`, plate, note: null, reportedAt: "2026-12-17T03:00:00Z", reportedBy: "Ana Sales", ...over });

describe("the Sales Manager's sold units to move", () => {
  it("lists a reported car until it is off PRICELIST and SOLD on the sold units sheet, with who reported it and when", () => {
    const rows = soldToMove([report("ABC1234")], new Set(["ABC1234"]), new Map(), new Set());
    expect(rows).toEqual([expect.objectContaining({ plate: "ABC1234", reportId: "r-ABC1234", reportedBy: "Ana Sales", reportedAt: "2026-12-17T03:00:00Z", onPricelist: true, onSoldSheet: false })]);
    expect(soldToMove([report("ABC1234")], new Set(), new Map([["ABC1234", "SOLD"]]), new Set())).toEqual([]);
    expect(soldToMove([report("ABC1234")], new Set(), new Map(), new Set())).toHaveLength(1); // off PRICELIST but not on the sold sheet yet
    expect(soldToMove([report("ABC1234")], new Set(), new Map([["ABC1234", "RESERVATION"]]), new Set())).toHaveLength(1); // a reservation is not the sale
  });
  it("adds the cars SOLD on the sold sheet or Sold in the app that are still on PRICELIST, without a report", () => {
    const rows = soldToMove([], new Set(["SOLD111", "APP2222", "FREE333"]), new Map([["SOLD111", "SOLD"]]), new Set(["APP2222"]));
    expect(rows.map((r) => [r.plate, r.reportId ?? null, r.onSoldSheet])).toEqual([["SOLD111", null, true], ["APP2222", null, false]]);
    expect(soldToMove([], new Set(), new Map([["SOLD111", "SOLD"]]), new Set(["APP2222"]))).toEqual([]); // off PRICELIST: nothing left to do unless reported
  });
  it("matches a report typed with spaces or in lower case", () => {
    const rows = soldToMove([report("abc 1234")], new Set(["ABC1234"]), new Map(), new Set(["ABC1234"]));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ plate: "ABC1234", reportId: "r-abc 1234" });
  });
  it("puts the reports first, newest first", () => {
    const rows = soldToMove([report("OLD1111", { reportedAt: "2026-12-10T00:00:00Z" }), report("NEW2222", { reportedAt: "2026-12-16T00:00:00Z" })], new Set(["SOLD333", "OLD1111", "NEW2222"]), new Map([["SOLD333", "SOLD"]]), new Set());
    expect(rows.map((r) => r.plate)).toEqual(["NEW2222", "OLD1111", "SOLD333"]);
  });
});

describe("a car sold before, bought back and on sale again", () => {
  it("counts only the sold sheet's rows from the car's current arrival on", () => {
    const rows = [{ plate: "RBY0001", status: "SOLD", on: "2026-03-10" }, { plate: "NEW0002", status: "SOLD", on: "2026-12-05" }, { plate: "NOD0003", status: "SOLD", on: null }];
    const sold = soldSince(rows, new Map([["RBY0001", "2026-11-20"], ["NEW0002", "2026-11-01"]]));
    expect(sold.get("RBY0001")).toBeUndefined(); // sold in March, back since November: on sale
    expect(sold.get("NEW0002")).toBe("SOLD");
    expect(sold.get("NOD0003")).toBe("SOLD"); // no date or no arrival known: as the sheet says
  });
  it("leaves out a report made before the car's current arrival", () => {
    const old = report("RBY0001", { reportedAt: "2026-03-11T00:00:00Z" });
    expect(soldToMove([old], new Set(["RBY0001"]), new Map(), new Set(), new Map([["RBY0001", "2026-11-20"]]))).toEqual([]);
    expect(soldToMove([old], new Set(["RBY0001"]), new Map(), new Set())).toHaveLength(1); // no arrival known: kept
  });
});

describe("a car sold and bought back on the sheets (22 Dec 2026)", () => {
  const sale = (on: string, status = "SOLD") => ({ plate: "GNV8341", status, on, buyer: "JUAN DELA CRUZ" });
  it("takes an undated sale at its month's end, the plate normalized", () => {
    expect(saleOf({ plate: "gnv 8341", status: "SOLD", fullPaidOn: null, reservedOn: null, monthKey: "2026-06", buyer: "X" })).toEqual({ plate: "GNV8341", status: "SOLD", on: "2026-06-31", buyer: "X" });
    expect(saleOf({ plate: "GNV8341", status: "SOLD", fullPaidOn: null, reservedOn: "2026-06-03", monthKey: "2026-06", buyer: "" }).on).toBe("2026-06-03");
  });
  it("keeps each plate's latest arrival, rows and app cars alike", () => {
    const m = latestArrivals([{ plate: "A", arrived: "2026-03-01" }, { plate: "A", arrived: "2026-10-27T00:00:00Z" }, { plate: "A", arrived: null }, { plate: "B", arrived: undefined }]);
    expect(m.get("A")).toBe("2026-10-27");
    expect(m.has("B")).toBe(false);
  });
  it("an undated sale in the month the car came in still counts as sold", () => {
    expect(soldSince([saleOf({ plate: "GNV8341", status: "SOLD", fullPaidOn: null, reservedOn: null, monthKey: "2026-10", buyer: "" })], new Map([["GNV8341", "2026-10-05"]])).get("GNV8341")).toBe("SOLD");
  });
  it("the sale of the earlier time round does not make the car on sale now sold", () => {
    expect(soldSince([sale("2026-06-10")], new Map([["GNV8341", "2026-10-27"]])).get("GNV8341")).toBeUndefined();
  });
  it("a row is an earlier round only when it came in before the car now and was SOLD in between", () => {
    const old = { plate: "GNV8341", arrived: "2026-03-01" };
    expect(earlierRound(old, [sale("2026-06-10")], "2026-10-27")).toBe(true);
    expect(earlierRound(old, [sale("2026-06-10", "RESERVATION")], "2026-10-27")).toBe(false); // reserved, never sold: the same car
    expect(earlierRound(old, [], "2026-10-27")).toBe(false); // the app's arrival typed differently: still its row
    expect(earlierRound(old, [sale("2026-11-02")], "2026-10-27")).toBe(false); // sold after the car came in again: this round's sale
    expect(earlierRound({ plate: "GNV8341", arrived: "2026-10-27" }, [sale("2026-06-10")], "2026-10-27")).toBe(false); // the new row
    expect(earlierRound(old, [sale("2026-06-10")], null)).toBe(false);
  });
  it("a car brought in again without a sale: its rows up to the kept record's arrival are the earlier round", () => {
    const row = { plate: "GNV8341", arrived: "2026-10-27" };
    expect(earlierRound(row, [], "2026-12-22", "2026-10-27")).toBe(true);
    expect(earlierRound({ plate: "GNV8341", arrived: "2026-12-21" }, [], "2026-12-22", "2026-10-27")).toBe(false); // its new row, typed a day before the app's date
    expect(earlierRound(row, [], "2026-10-27", "2026-10-27")).toBe(false); // the car now came in that day: its own row
  });
});
