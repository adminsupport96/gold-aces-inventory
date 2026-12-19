import { describe, expect, it } from "vitest";
import { categoriesForRole, NOTIFY_CATEGORIES } from "@/lib/notify/categories";
import { digestText, weeklyText } from "@/lib/notify/digests";
import { checkConnectCode, makeConnectCode } from "@/lib/notify/link";
import { repairsAddedText } from "@/lib/notify/group-text";
import { isQuiet, sendAfter } from "@/lib/notify/quiet";

const manila = (iso: string) => new Date(`${iso}+08:00`);

describe("quiet hours (Manila)", () => {
  it("are 21:00 to 07:00", () => {
    expect(isQuiet(manila("2026-11-18T06:59:00"))).toBe(true);
    expect(isQuiet(manila("2026-11-18T07:00:00"))).toBe(false);
    expect(isQuiet(manila("2026-11-18T20:59:00"))).toBe(false);
    expect(isQuiet(manila("2026-11-18T21:00:00"))).toBe(true);
    expect(isQuiet(manila("2026-11-18T00:30:00"))).toBe(true);
  });
  it("holds a message until 07:00 of the right day", () => {
    expect(sendAfter(manila("2026-11-18T22:15:00")).toISOString()).toBe(manila("2026-11-19T07:00:00").toISOString());
    expect(sendAfter(manila("2026-11-19T02:15:00")).toISOString()).toBe(manila("2026-11-19T07:00:00").toISOString());
    const noon = manila("2026-11-18T12:00:00");
    expect(sendAfter(noon).getTime()).toBe(noon.getTime());
  });
});

describe("the connect code (the app only sends: it never reads the bot's messages)", () => {
  const token = "123456:test-bot-token";
  const user = "0b1c2d3e-4f50-6172-8394-a5b6c7d8e9f0";
  const at = 1_800_000_000_000;
  it("is six digits, for this person and this Telegram ID", () => {
    const code = makeConnectCode(token, user, "123456789", at);
    expect(code).toMatch(/^\d{6}$/);
    expect(checkConnectCode(token, user, "123456789", code, at + 5 * 60_000)).toBe(true);
    expect(checkConnectCode(token, user, " 123456789 ", ` ${code} `, at)).toBe(true);
  });
  it("is refused for another ID, another person, another bot, a wrong code or after 15 minutes", () => {
    const code = makeConnectCode(token, user, "123456789", at);
    expect(checkConnectCode(token, user, "987654321", code, at)).toBe(false);
    expect(checkConnectCode(token, "1b1c2d3e-4f50-6172-8394-a5b6c7d8e9f0", "123456789", code, at)).toBe(false);
    expect(checkConnectCode("other", user, "123456789", code, at)).toBe(false);
    expect(checkConnectCode(token, user, "123456789", code === "000000" ? "000001" : "000000", at)).toBe(false);
    expect(checkConnectCode(token, user, "123456789", code, at + 31 * 60_000)).toBe(false);
  });
});

describe("the group chat", () => {
  it("gets the system problems, and nobody gets them one by one", () => {
    expect(NOTIFY_CATEGORIES.find((c) => c.id === "system_alert")?.group).toBe(true);
    expect(categoriesForRole("super_admin").map((c) => c.id)).not.toContain("system_alert");
  });
  it("is told about a new unit for repairs: plate, car, every repair line and who added it", () => {
    const t = repairsAddedText({ plate: "NAS3571", car: "2019 Toyota Vios", lines: ["Flat tire", "Aircon weak"], by: "Franceska" }, "https://x/repairs");
    expect(t).toBe("🔧 New unit for repairs: NAS3571\n2019 Toyota Vios\n• Flat tire\n• Aircon weak\nAdded by Franceska. Waiting for approval: https://x/repairs");
  });
  it("only informs when Repairs is switched off: no approval link", () => {
    expect(repairsAddedText({ plate: "NAS3571", car: "", lines: ["Flat tire"], by: "Franceska" }, null)).toBe("🔧 New unit for repairs: NAS3571\n• Flat tire\nAdded by Franceska.");
  });
});

describe("categories", () => {
  it("every role that gets messages has some, and ids are unique", () => {
    const ids = NOTIFY_CATEGORIES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const role of ["sales", "buying", "admin", "super_admin"] as const) expect(categoriesForRole(role).length).toBeGreaterThanOrEqual(1);
  });
  it("only the Admin alert ignores quiet hours", () => {
    expect(NOTIFY_CATEGORIES.filter((c) => c.urgent).map((c) => c.id)).toEqual(["system_alert"]);
  });
  it("nothing mentions PCF", () => {
    expect(JSON.stringify(NOTIFY_CATEGORIES)).not.toMatch(/pcf|voucher|petty/i);
  });
});

describe("digest words", () => {
  it("is empty when there is nothing to say", () => {
    expect(digestText("⏰ Your deals", "2026-11-18", [], "link")).toBeNull();
  });
  it("lists items and stays short when there are many", () => {
    const items = Array.from({ length: 60 }, (_, i) => ({ title: `Deal ${i}`, detail: "late" }));
    const text = digestText("⏰ Your deals", "2026-11-18", items, "https://x")!;
    expect(text).toContain("Deal 0");
    expect(text).toContain("and 35 more");
    expect(text.length).toBeLessThan(4096);
  });
  it("writes the weekly summary", () => {
    const text = weeklyText("2026-11-23", { receiptsSaved: 12, overdueDeals: 5, overdueBalance: "₱120,000.00", carsNeedScan: 7, carsHandedOff: 2, reviewOpen: 56 }, "https://x");
    expect(text).toContain("Receipts this week: 12");
    expect(text).toContain("56 in the data check");
  });
});

describe("messages about the browser tests", () => {
  it("are known by the tests' made-up names, so only the Super Admin gets them", async () => {
    const { isTestMessage } = await import("@/lib/notify");
    expect(isTestMessage("🗑 Transaction deleted ZZT-E2E-D93774 · ZZT E2E Docs Buyer")).toBe(true);
    expect(isTestMessage("🚗 New car added: ZZT7001 2020 Toyota Vios")).toBe(true);
    expect(isTestMessage("✅ IN documents approved: 21 Toyota Vios (ZZT 4821)")).toBe(true);
    expect(isTestMessage("🚗 New car added: ZZT-7002 2022 Honda City")).toBe(true);
    expect(isTestMessage("🚗 New car added: NIJ6385 2023 Toyota Vios")).toBe(false);
  });
});
