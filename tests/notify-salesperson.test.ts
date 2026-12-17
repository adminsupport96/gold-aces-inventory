import { describe, expect, it } from "vitest";
import { moneyMessageTo } from "@/lib/notify/salesperson";

const people = [
  { id: "u-david", full_name: "David Reyes", role: "sales" },
  { id: "u-ana", full_name: "Ana Cruz", role: "sales_manager" },
  { id: "u-dave-buying", full_name: "David Lim", role: "buying" },
];

describe("who hears 'deal settled' and 'loan released' (17 Dec 2026)", () => {
  it("is the salesperson named on the deal, not whoever typed the receipt", () => {
    expect(moneyMessageTo("DAVID", "u-buying-clerk", people)).toEqual(["u-david"]); // only people in Sales count, not David from Buying
    expect(moneyMessageTo("ana", "u-buying-clerk", people)).toEqual(["u-ana"]);
  });
  it("falls back to the person who made the deal when no one in Sales has that name", () => {
    expect(moneyMessageTo("", "u-david", people)).toEqual(["u-david"]);
    expect(moneyMessageTo("PEDRO", "u-clerk", people)).toEqual(["u-clerk"]);
  });
});
