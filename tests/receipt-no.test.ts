import { describe, expect, it, vi } from "vitest";
import { nextReceiptNo, saveNumbered } from "@/lib/deal/receipt-no";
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

describe("a number someone else took a moment before", () => {
  const taken = { error: { message: "receipt_no_taken" } }, saved = { error: null };
  it("is replaced by the next one until the receipt is saved", async () => {
    const save = vi.fn().mockResolvedValueOnce(taken).mockResolvedValueOnce(taken).mockResolvedValue(saved);
    const next = vi.fn().mockResolvedValueOnce("1001").mockResolvedValueOnce("1002");
    expect(await saveNumbered("1000", next, save)).toBe(saved);
    expect(save.mock.calls).toEqual([["1000"], ["1001"], ["1002"]]);
  });
  it("is given up after five tries", async () => {
    const save = vi.fn().mockResolvedValue(taken);
    expect(await saveNumbered("1000", async () => "1001", save)).toBe(taken);
    expect(save).toHaveBeenCalledTimes(5);
  });
  it("is the only thing tried again", async () => {
    const refused = { error: { message: "plate_in_use" } }, save = vi.fn().mockResolvedValue(refused), next = vi.fn();
    expect(await saveNumbered("1000", next, save)).toBe(refused);
    expect(save).toHaveBeenCalledTimes(1);
    expect(next).not.toHaveBeenCalled();
  });
});
