import { describe, expect, it } from "vitest";
import { MONTH_COLUMNS } from "@/lib/bible/layout";
import { BUYER_HEADER, buyerRows, planPeople, SELLER_HEADER, sellerRows, soldBuyers } from "@/lib/clients/people-tabs";

describe("the clients sheet", () => {
  it("puts each buyer on one row under the header, as the database has them", () => {
    const rows = buyerRows([{ id: "b1", fullName: "JUAN DELA CRUZ", mobile: "09171234567", email: "juan@gmail.com", address: "CEBU CITY", birthday: "1990-01-02", idType: "Passport", idNo: "P1234567A", promoOk: true, sold: { on: "2026-12-21", cars: [{ plate: "ABC1234", year: "19", model: "TOYOTA VIOS" }, { plate: "NEW2222", year: "20", model: "KIA RIO" }] }, createdAt: "2026-12-20T03:00:00Z", createdBy: "u1", createdByName: "Ana", deals: [{ id: "d1", dealNo: "GA-0001", on: "2026-12-20" }, { id: "d2", dealNo: "GA-0002", on: "2026-12-21" }] }]);
    expect(rows[0]).toEqual(BUYER_HEADER);
    expect(rows[1]).toEqual(["2026-12-21", "ABC1234, NEW2222", "19, 20", "TOYOTA VIOS, KIA RIO", "JUAN DELA CRUZ", "09171234567", "juan@gmail.com", "CEBU CITY", "1990-01-02", "Passport", "P1234567A", "YES", "2026-12-20", "Ana", "GA-0001, GA-0002"]);
    expect(rows[1]).toHaveLength(BUYER_HEADER.length);
  });
  it("adds the buyer of every SOLD row of a month tab, newest first, but one a registered buyer already shows", () => {
    const row = (v: Record<string, string>) => MONTH_COLUMNS.map((c) => ({ YM: "19", MAKE: "KIA", MODEL: "RIO", STATUS: "SOLD", ...v })[c.header] ?? "");
    const tab = [MONTH_COLUMNS.map((c) => c.header), ...[["AAA1111", "ANA CRUZ", "Release on Monday Dec 7"], ["BBB2222", "BEN DY", "cash 11/14"], ["CCC3333", "CARL UY", "On going process"], ["DDD4444", "DINA SY", "Jan 5"], ["EEE5555", "", "Dec 1"], ["FFF6666", "JUAN DELA CRUZ", "Dec 2"]]
      .map(([plate, name, release]) => row({ "PLATE NUMBER": plate, "SOLD TO": name, "RELEASE DATE w/ NOTES": release, "CONTACT #": name === "BEN DY" ? "NO AR #" : "9171234567", ADDRESS: "CEBU" })), row({ "PLATE NUMBER": "GGG7777", "SOLD TO": "GINA LIM", STATUS: "CANCELLED" })];
    const sales = soldBuyers("2026-12", tab);
    const juan = { id: "b1", fullName: "JUAN DELA CRUZ", mobile: "09998887777", email: "j@g.com", address: "CEBU CITY", birthday: null, idType: null, idNo: null, promoOk: false, sold: { on: "2026-12-02", cars: [{ plate: "FFF 6666", year: "19", model: "KIA RIO" }] }, createdAt: "2026-12-02T03:00:00Z", createdBy: null, createdByName: null, deals: [] };
    const rows = buyerRows([juan], sales);
    expect(rows.slice(1).map((r) => [r[0], r[1], r[5]])).toEqual([["2026-12-02", "FFF 6666", "09998887777"], ["2027-01-05", "DDD4444", "09171234567"], ["2026-12-07", "AAA1111", "09171234567"], ["2026-12", "CCC3333", "09171234567"], ["2026-11-14", "BBB2222", "NO AR #"]]);
    expect(rows[2]).toEqual(["2027-01-05", "DDD4444", "19", "KIA RIO", "DINA SY", "09171234567", "", "CEBU", "", "", "", "", "", "", ""]);
  });
  it("only adds the buyers missing from the Buyers tab and fills empty boxes: what is typed there stays", () => {
    const HEAD = ["DATE SOLD", "PLATE", "MY NOTES", "FULL NAME", "MOBILE", "ADDRESS"]; // the owner's own arrangement
    const buyer = (on: string, plate: string, name: string, contact = "", address = "") => ({ carId: "", on, plate, year: "19", model: "KIA RIO", name, contact, address });
    const have = [HEAD, ["2026-12-07", "AAA 1111", "vip", "ANNA CRUZ", "", "TYPED"], [46357, "BBB2222", "", "BEN DY", 9171234567, ""], ["2026-12", "CCC3333", "", "CARL UY"], ["", "", "", "WALK IN BUYER"], [], ["2026-03-01", "EEE5555", "", "OLD OWNER"]];
    const want = buyerRows([], [buyer("2026-12-07", "AAA1111", "ANA CRUZ", "09170000001", "CEBU"), buyer("2026-12-01", "BBB2222", "BENJAMIN DY", "09171234567"), buyer("2026-12-09", "CCC3333", "CARL UY"), buyer("2026-12-20", "EEE5555", "NEW OWNER"), buyer("2026-12-28", "FFF6666", "FE SY", "0917", "TALISAY")]);
    const p = planPeople(7, have, want), sets = (p.requests as { updateCells?: { range: Record<string, number>; rows: { values: { userEnteredValue?: { stringValue: string } }[] }[] } }[]).flatMap((r) => (r.updateCells ? [[r.updateCells.range.startRowIndex, r.updateCells.range.startColumnIndex, r.updateCells.rows.map((x) => x.values.map((v) => v.userEnteredValue?.stringValue ?? ""))]] : []));
    expect(sets).toEqual([[3, 0, [["2026-12-09"]]], [1, 4, [["09170000001"]]], [1, 0, [["2026-12-28", "FFF6666", "", "FE SY", "0917", "TALISAY"], ["2026-12-20", "EEE5555", "", "NEW OWNER", "", ""]]]]);
    expect(p.requests.at(-2)).toEqual({ insertDimension: { range: { sheetId: 7, dimension: "ROWS", startIndex: 1, endIndex: 3 }, inheritFromBefore: false } });
    expect([p.added, p.filled]).toEqual([2, 2]);
    expect(planPeople(7, want, want).requests).toEqual([]);
    expect(() => planPeople(7, [["#REF!"]], want)).toThrow("nothing written");
  });
  it("adds only the missing sellers: a row stays when its car is gone, a car bought back gets a second row, a co-owner sharing the mobile keeps their own", () => {
    const s = (arrived: string, plate: string, name: string, more = {}) => ({ plate, car: "", year: "19", model: "KIA RIO", name, owner: name, address: null, idType: null, idNo: null, idExpiry: null, contact: null, email: null, arrived, ...more });
    const have = sellerRows([s("2026-12-20", "AAA1111", "CO OWNER", { contact: "09171234567" }), s("2026-12-20", "AAA1111", "ANA CRUZ", { contact: "09171234567" }), s("2026-05-01", "GON9999", "LEFT LONG AGO"), s("2026-06-01", "BBB2222", "FIRST SELLER")]);
    const p = planPeople(7, have, sellerRows([s("2027-01-05", "BBB2222", "SECOND SELLER"), s("2026-12-20", "AAA1111", "ANA CRUZ", { contact: "09171234567", address: "CEBU" }), s("2026-12-20", "AAA1111", "CO OWNER", { contact: "09171234567", address: "TALISAY" })]));
    expect([p.added, p.filled]).toEqual([1, 2]);
    const sets = (p.requests as { updateCells?: { range: Record<string, number>; rows: { values: { userEnteredValue?: { stringValue: string } }[] }[] } }[]).flatMap((r) => (r.updateCells ? [[r.updateCells.range.startRowIndex, r.updateCells.rows[0].values.map((v) => v.userEnteredValue?.stringValue ?? "").filter(Boolean).slice(0, 5).at(-1)]] : []));
    expect(sets).toEqual([[2, "CEBU"], [1, "TALISAY"], [1, "SECOND SELLER"]]);
  });
  it("puts each car's seller on one row, blanks where nothing was saved", () => {
    const rows = sellerRows([{ plate: "NKF4771", car: "19 TOYOTA VIOS", year: "19", model: "TOYOTA VIOS", name: "JUAN REYES", owner: "PEDRO REYES", address: null, idType: "UMID", idNo: "0111-2345678-9", idExpiry: null, contact: null, email: null, arrived: "2026-12-18" }]);
    expect(rows[0]).toEqual(SELLER_HEADER);
    expect(rows[1]).toEqual(["2026-12-18", "NKF4771", "19", "TOYOTA VIOS", "JUAN REYES", "PEDRO REYES", "", "UMID", "0111-2345678-9", "", "", "", "2026-12-18"]);
  });
});
