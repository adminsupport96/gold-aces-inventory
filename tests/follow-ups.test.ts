import { describe, expect, it } from "vitest";
import { followUps, isRed, remarkCells, sortFollowUps, tabsToRead, type SheetCell } from "@/lib/home/follow-ups";

// made-up clients in the tab's columns; "!" in front of a text is a red cell
const cell = (t: string): SheetCell => (t.startsWith("!") ? { text: t.slice(1), red: true } : { text: t, red: false });
const HEAD = ["#", "DATE", "REMARKS", "MARKETING", "SOURCE", " BUYER", "NUMBER", "UNIT", "Branch", "SALES", "Update", "Update 2", "Update 3", "Update 4"].map(cell);
const client = (buyer: string, remarks: string, ...updates: string[]) => ["1", "12/1/2026", remarks, "Sam", "", buyer, "", "22 Wigo", "", "JHAY", ...updates].map(cell);
const DEC = { year: 2026, month: 12 };
const read = (...rows: SheetCell[][]) => followUps([HEAD, ...rows], DEC).map((f) => [f.client, f.due, f.note]);

describe("the clients to follow up", () => {
  it("takes the red cell after the last note as the next follow-up, however it is written", () => {
    expect(read(
      client("A", "VISITED", "visited", "!12/30 UPDATE"), client("B", "VISITED", "visited", "called", "!12/30. UPDATE"), client("C", "VISITED", "!12/28/2026. UPDATE"),
      client("D", "VISITED", "visited", "!JANUARY UPDATE. 1/2 UPDATE"), client("E", "VISITED", "visited", "!1/9 pa mahuman, for Update"),
      client("F", "VISITED", "visited", "!12/28. UPDATE. Called by Faith, no answer, left a message"), client("G", "VISITED", "!12/26. asked", "called", "!12/30 UPDATE"),
      client("H", "VISITED", "visited", "12/10 UPDATE"), // nobody made it red
    )).toEqual([
      ["A", "2026-12-30", "visited"], ["B", "2026-12-30", "called"], ["C", "2026-12-28", ""], ["D", "2027-01-02", "visited"], ["E", "2027-01-09", "visited"],
      ["F", "2026-12-28", "12/28. UPDATE. Called by Faith, no answer, left a message"], ["G", "2026-12-30", "called"], ["H", "2026-12-10", "visited"],
    ]);
  });
  it("leaves out clients who are done or only waiting, and keeps a visit with no next date", () => {
    expect(read(
      client("Sold", "SOLD", "visited", "!12/30 UPDATE"), client("Pass", "PASS", "!12/11 call again"), client("Stock", "WAITING FOR STOCKS", "visited", "!WAITING FOR STOCK"),
      client("Stock 2", "WAITING FOR STOCKS", "!12/22. Alphie, waiting for stock"), client("Reserved", "RESERVED", "done deal"), client("", "", ""),
      client("Called", "VISITED", "visited", "12/28. UPDATE. Called twice, no answer, left a message"), client("Dated stock", "WAITING FOR STOCKS", "!12/30 UPDATE"),
    )).toEqual([["Called", null, "12/28. UPDATE. Called twice, no answer, left a message"], ["Dated stock", "2026-12-30", ""]]);
  });
  it("sorts them into missed (passed, then no date) and due today; later ones wait", () => {
    const list = followUps([HEAD, client("Later", "VISITED", "!12/30 UPDATE"), client("None", "VISITED", "visited"), client("Today", "VISITED", "!12/29 UPDATE"), client("Late", "VISITED", "!12/28 UPDATE"), client("Later still", "VISITED", "!1/4 UPDATE")], DEC);
    const r = sortFollowUps(list, "2026-12-29");
    expect([r.missed.map((f) => f.client), r.today.map((f) => f.client)]).toEqual([["Late", "None"], ["Today"]]);
    expect(sortFollowUps(list, "2027-01-04").today.map((f) => f.client)).toEqual(["Later still"]);
  });
  it("reads this month's tab and last month's, over the new year too", () => {
    const tabs = ["DEC SUMMARY", "DECEMBER GA PASULOD & DEALS", "NOVEMBER GA PASULOD & DEALS", "OCTOBER GA PASULOD & DEALS"];
    expect(tabsToRead(tabs, "2026-12-29").map((t) => t.title)).toEqual(["DECEMBER GA PASULOD & DEALS", "NOVEMBER GA PASULOD & DEALS"]);
    expect(tabsToRead(tabs, "2027-01-04")).toEqual([{ title: "DECEMBER GA PASULOD & DEALS", year: 2026, month: 12 }]);
  });
  it("finds a new month's tab by its month, with a year in its name or not", () => {
    expect(tabsToRead(["JANUARY 2027 GA PASULOD & DEALS", "DEC SUMMARY", "DECEMBER GA PASULOD & DEALS"], "2027-01-04").map((t) => t.title)).toEqual(["JANUARY 2027 GA PASULOD & DEALS", "DECEMBER GA PASULOD & DEALS"]);
    expect(tabsToRead(["APRIL 2026 PASULOD & DEALS", "APR SUMMARY", "MARKETING PASULOD"], "2027-04-04")).toEqual([]);
  });
  it("writes a remark where the team does: over the bare reminder, or after the last note, then the next call in red", () => {
    const put = (next: string | null, ...updates: string[]) => remarkCells(HEAD, client("A", "VISITED", ...updates), DEC, { agent: "Jhay", text: " no answer,\n will update ", next }, "2026-12-29");
    const said = "12/29. JHAY: no answer, will update";
    expect(put("2027-01-04", "visited", "!12/29 UPDATE")).toEqual([{ col: 11, text: said, fill: "row" }, { col: 12, text: "1/4 UPDATE", fill: "red" }]);
    expect(put(null, "visited", "!JANUARY UPDATE. 1/2 UPDATE")).toEqual([{ col: 11, text: said, fill: "row" }]);
    // words of their own in the reminder's cell are kept
    expect(put(null, "visited", "!1/9 pa mahuman, for Update")).toEqual([{ col: 11, fill: "row" }, { col: 12, text: said }]);
    expect(put(null, "!12/28. UPDATE. Called by Faith, no answer, left a message")).toEqual([{ col: 10, fill: "row" }, { col: 11, text: said }]);
    expect(put(null, "visited")).toEqual([{ col: 11, text: said }]);
    expect(put(null)).toEqual([{ col: 10, text: said }]);
    // what was written is read back as a note, and the next call as the next follow-up
    expect(read(client("A", "VISITED", "visited", said, "!1/4 UPDATE"), client("B", "WAITING FOR STOCKS", "visited", said), client("C", "VISITED", "12/29. JHAY: will update"))).toEqual([["A", "2027-01-04", said], ["C", null, "12/29. JHAY: will update"]]);
  });
  it("knows red from the sheet's other colors, and says when the headings moved", () => {
    const c = (hex: string) => ({ red: parseInt(hex.slice(0, 2), 16) / 255, green: parseInt(hex.slice(2, 4), 16) / 255, blue: parseInt(hex.slice(4), 16) / 255 });
    for (const r of ["f4cccc", "ea9999", "ff0000"]) expect(isRed(c(r))).toBe(true);
    for (const n of ["fff2cc", "c9daf8", "d9ead3", "cccccc", "ffffff", "ead1dc"]) expect(isRed(c(n))).toBe(false);
    expect(() => followUps([[cell("DATE")]], DEC)).toThrow(/headings changed/);
  });
});
