import { describe, expect, it } from "vitest";
import { agentNamed, agentSales, battingAverage, clientsOf } from "@/lib/home/agent";
import { followUps, leads, mobile, type SheetCell } from "@/lib/home/follow-ups";
import { collectibles, rowKey } from "@/lib/home/sales-manager";
import { ROLES, seesOwnOnly } from "@/lib/roles";
import { soldRows } from "@/lib/sold/rows";

// made-up rows in the sold units sheet's columns A to AD
const sale = (no: number, sales: string, status: string, more: Record<number, string> = {}) => { const o: Record<number, string> = { 0: String(no), 2: sales, 3: "21", 4: "TOYOTA", 5: "VIOS", 7: `ZZT100${no}`, 26: status, ...more }; return Array.from({ length: 30 }, (_, i) => o[i] ?? ""); };
const ROWS = [
  ...soldRows("DEC 2026 SALES", [sale(1, "JHAY-FAITH", "SOLD"), sale(2, "FAITH", "SOLD"), sale(3, "JHAY", "RESERVATION", { 24: "12/28 - On going process" }), sale(4, "CLOI", "RESERVATION"), sale(5, "JHAY", "CANCELLED")]),
  ...soldRows("NOV 2026 SALES", [sale(6, "JHAY", "RESERVATION"), sale(7, "JHAY", "SOLD")]),
];
const plates = (l: { plate: string }[]) => l.map((u) => u.plate);

describe("a salesperson's own dashboard", () => {
  it("knows the agent by the name inside the account's name, whole words only", () => {
    expect(["Jhay", "Adrian Cloi Cortes", "FAITH", "Jhayson Cruz", "Ana", "", null].map(agentNamed)).toEqual(["Jhay", "Cloi", "Faith", null, null, null, null]);
    expect(ROLES.filter(seesOwnOnly)).toEqual(["sales"]);
  });
  it("holds only the agent's units: this month's sold, the open reservations of the newest tab, never a stale one", () => {
    const jhay = agentSales(ROWS, "2026-12", "Jhay");
    expect([jhay.soldCount, plates(jhay.sold), plates(jhay.pending), jhay.pending[0].stage]).toEqual([0.5, ["ZZT1001"], ["ZZT1003"], "12/28 - On going process"]);
    expect(plates(agentSales(ROWS, "2026-12", "Cloi").pending)).toEqual(["ZZT1004"]);
    const next = agentSales(ROWS, "2027-01", "Jhay"); // the new month has no tab yet: the reservation is still open
    expect([next.soldCount, next.sold.length, plates(next.pending)]).toEqual([0, 0, ["ZZT1003"]]);
    expect(agentSales([], "2026-12", "Jhay")).toEqual({ soldCount: 0, sold: [], pending: [] });
  });
  it("says whose a collectible is", () => {
    expect(collectibles(ROWS, new Set([rowKey("2026-12", 1), rowKey("2026-12", 2)])).map((c) => c.agents)).toEqual([["Jhay", "Faith"], ["Faith"]]);
  });
  it("divides sold by the clients given to the agent, a shared one being part of one", () => {
    expect(battingAverage(1.5, ["JHAY", "jhay", "JHAY, FAITH", "FAITH", "SAM", ""], "Jhay")).toBe(60);
    expect(battingAverage(2, ["FAITH"], "Jhay")).toBeNull();
  });
  it("takes the agent's clients with their numbers, and counts every client of the tab as a lead", () => {
    const row = (...t: string[]): SheetCell[] => t.map((text) => ({ text, red: false }));
    const tab = [row("REMARKS", "BUYER", "NUMBER", "UNIT", "SALES", "Update"), row("VISITED", "A", "9170000001", "Vios", "JHAY", "visited"), row("VISITED", "B", "", "Vios", "JHAY, FAITH", "visited"), row("SOLD", "C", "", "Vios", "FAITH"), row("PASS", "", "", "", "CLOI"), row("", "", "", "", "")];
    const list = followUps(tab, { year: 2026, month: 12 });
    expect(clientsOf(list, "Jhay").map((f) => [f.client, f.phone])).toEqual([["A", "9170000001"], ["B", ""]]);
    expect([clientsOf(list, "Faith").map((f) => f.client), clientsOf(list, "Cloi")]).toEqual([["B"], []]);
    expect(leads(tab)).toEqual(["JHAY", "JHAY, FAITH", "FAITH", "CLOI"]);
  });
  it("reads a mobile number however it was typed", () => {
    for (const t of ["9170000001", "0917-000-0001", "+63 917 000 0001", "917 000 0001 / 0918 000 0002", "639170000001"]) expect(mobile(t)).toBe("09170000001");
    for (const t of ["", "FB", "032 000 0000", "91700000012345"]) expect(mobile(t)).toBeNull();
  });
});
