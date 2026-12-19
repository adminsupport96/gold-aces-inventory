import { describe, expect, it } from "vitest";
import { nextReceiptNo } from "@/lib/deal/receipt-no";
import { parseSettings } from "@/lib/deal/settings";

describe("the app-given receipt number", () => {
  it("starts at the Admin's first number", () => {
    expect(nextReceiptNo([], 2542)).toBe("2542");
    expect(nextReceiptNo([], 1)).toBe("1");
  });
  it("follows the highest number used, ignoring ones with letters", () => {
    expect(nextReceiptNo(["2542", "2600", "99", "A-3000", " 2601 "], 2542)).toBe("2602");
    expect(nextReceiptNo(["5"], 2542)).toBe("2542");
  });
  it("is 1 when Settings never set it, and a bad value falls back to 1", () => {
    expect(parseSettings({}).print.firstReceiptNo).toBe(1);
    expect(parseSettings({ print: { firstReceiptNo: 2542 } }).print.firstReceiptNo).toBe(2542);
    expect(parseSettings({ print: { firstReceiptNo: -3 } }).print.firstReceiptNo).toBe(1);
  });
});
