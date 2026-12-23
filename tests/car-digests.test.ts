import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sessionNotRequired } from "@/proxy";

type Row = Record<string, unknown>;
const h = vi.hoisted(() => ({
  cars: [] as Row[], papers: [] as Row[], sheet: [] as string[][], test: false, seen: null as string | null, links: [] as { userId: string; chatId: number }[],
  roles: {} as Record<string, string>, outbox: [] as Row[], sent: [] as { chat: number; text: string }[], sending: null as null | (() => Promise<void>),
}));

// the few database calls the messages make, over plain lists
function table(name: string) {
  let rows: Row[] = name === "docs_units_current" ? h.cars : name === "profiles" ? Object.entries(h.roles).map(([id, role]) => ({ id, role })) : name === "notify_outbox" ? h.outbox : name === "repair_bot_kv" && h.seen ? [{ value: h.seen }] : [];
  let patch: Row | null = null, failed = false;
  const where: ((r: Row) => boolean)[] = []; // checked when the call runs, together with the change, as the database does
  const done = () => { rows = rows.filter((r) => where.every((w) => w(r))); if (patch) for (const r of rows) Object.assign(r, patch); return { data: failed ? null : rows.map((r) => ({ ...r })), error: failed ? { message: "duplicate" } : null }; };
  const q: Record<string, unknown> = {
    select: () => q, order: () => q, range: () => q, limit: () => q,
    in: (c: string, v: unknown[]) => { where.push((r) => v.includes(r[c])); return q; },
    eq: (c: string, v: unknown) => { if (name === "notify_outbox" || name === "notify_prefs") where.push((r) => r[c] === v); return q; },
    is: (c: string, v: unknown) => { where.push((r) => (r[c] ?? null) === v); return q; },
    lt: (c: string, v: number) => { where.push((r) => Number(r[c]) < v); return q; },
    lte: (c: string, v: string) => { where.push((r) => String(r[c]) <= v); return q; },
    update: (p: Row) => { patch = p; return q; },
    insert: (r: Row) => { if (h.outbox.some((o) => o.user_id === r.user_id && o.dedupe_key === r.dedupe_key)) failed = true; else { const row = { id: String(h.outbox.length + 1), attempts: 0, sent_at: null, ...r }; h.outbox.push(row); rows = [row]; } return q; },
    upsert: async (r: Row) => { h.seen = String(r.value); return { error: null }; },
    single: async () => { const d = done(); return { ...d, data: d.data?.[0] ?? null }; }, maybeSingle: async () => ({ data: done().data?.[0] ?? null, error: null }),
    then: (ok: (v: unknown) => unknown) => Promise.resolve(done()).then(ok),
  };
  return q;
}
vi.mock("@/lib/notify/store", () => ({ notifyDb: () => ({ from: table }), allLinks: async () => h.links, noteLinkError: async () => undefined }));
vi.mock("@/lib/notify/bot", () => ({ TelegramError: class extends Error {}, sendTo: async (chat: number, text: string) => { await h.sending?.(); h.sent.push({ chat, text }); } }));
vi.mock("@/lib/docs/data", () => ({ listCarRows: async () => h.papers }));
vi.mock("@/lib/pricelist/sheet", () => ({ priceListSheetOn: () => true, priceListTestMode: () => h.test, readPriceListValues: async () => h.sheet }));

import { lackingDocs, lackingItems, newForRepair, type StockCar } from "@/lib/notify/car-digests";
import { appUrl, flushOutbox } from "@/lib/notify";

const car = (plate_no: string, over: Partial<StockCar> = {}): StockCar => ({ plate_no, plate_display: plate_no, year_model: "21", make: "TOYOTA", model_variant: "VIOS", arrival_date: "2026-12-22", stock_state: "Onhand", stock_note: null, ...over });
const listed = (plate: string, a: string, remarks = "") => [a, "21", "TOYOTA VIOS", "RED", "50TKM", "AT", "500000", plate, plate, "", "", "", "12/20/2026", remarks];

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-23T10:00:00+08:00") });
  Object.assign(h, { cars: [], papers: [], sheet: [["", "YR", "MAKE", "", "", "", "", "", "PLATE #"]], test: false, seen: null, outbox: [], sent: [], sending: null,
    links: [1, 2, 3, 4].map((n) => ({ userId: `u${n}`, chatId: n })), roles: { u1: "buying", u2: "buying", u3: "sales", u4: "super_admin" } });
});

describe("cars lacking documents", () => {
  it("names each unsold car and what it lacks; the old stock with no paper in the app is left out", () => {
    const items = lackingItems(
      [car("NEW1234"), car("OLD1234", { arrival_date: "2026-05-01" }), car("OLD5678", { arrival_date: "2026-06-01" }), car("SOL1234", { stock_state: "Sold" }), car("OKK1234")],
      [{ plate: "OLD5678", files: 2, lacking: ["ID of the registered owner"] }, { plate: "OKK1234", files: 3, lacking: [] }],
    );
    expect(items).toEqual([
      { title: "OLD5678 · 21 TOYOTA VIOS", detail: "Lacking: ID of the registered owner" },
      { title: "NEW1234 · 21 TOYOTA VIOS", detail: "Lacking: Official receipt (OR), Certificate of registration (CR), ID of the registered owner" },
    ]);
  });
  it("goes to the whole Buying team, and to nobody else, once in 3 days", async () => {
    h.cars = [car("NEW1234") as unknown as Row];
    await lackingDocs("2026-12-23"); await lackingDocs("2026-12-23");
    expect(h.sent.map((s) => s.chat)).toEqual([1, 2]);
    await lackingDocs("2026-12-26");
    expect(h.sent.map((s) => s.chat)).toEqual([1, 2, 1, 2]);
  });
});

describe("a car now for repair", () => {
  it("the first run only remembers; then each new one is told once, to the Admins and not to Buying", async () => {
    h.sheet.push(listed("AAA1111", "0"), listed("BBB2222", "1"));
    await newForRepair("2026-12-23"); expect(h.sent).toEqual([]);
    h.sheet[2] = listed("BBB2222", "0", "REPAINT");
    await newForRepair("2026-12-23"); await newForRepair("2026-12-23");
    expect(h.sent.map((s) => s.chat)).toEqual([4]);
    expect(h.sent[0].text).toContain("BBB2222"); expect(h.sent[0].text).toContain("REPAINT"); expect(h.sent[0].text).not.toContain("AAA1111");
  });
  it("a test sheet tells no one, also when test mode ends", async () => {
    h.test = true; h.sheet.push(listed("AAA1111", "0"));
    await newForRepair("2026-12-23"); await newForRepair("2026-12-23");
    h.test = false; await newForRepair("2026-12-23");
    expect(h.sent).toEqual([]);
  });
});

describe("sending", () => {
  it("two servers at the same moment send a held message once", async () => {
    h.outbox = [{ id: "1", user_id: "u1", body: "hello", attempts: 0, sent_at: null, send_after: "2026-12-23T00:00:00.000Z" }];
    h.sending = async () => { h.sending = null; await flushOutbox(new Date()); }; // a second run starts while the first is sending
    await Promise.all([flushOutbox(new Date()), flushOutbox(new Date())]);
    expect(h.sent).toHaveLength(1);
  });
  it("links open the live app, and the schedule calls a route that takes its own secret", () => {
    vi.stubEnv("APP_URL", ""); vi.stubEnv("APP_BASE_URL", "");
    expect(appUrl("/documents")).toBe("https://gold-aces-inventory-zl3e.vercel.app/documents");
    vi.unstubAllEnvs();
    const { schedules } = JSON.parse(readFileSync("vercel.json", "utf8")) as { schedules: Record<string, { path: string }> };
    expect(Object.values(schedules).every((s) => sessionNotRequired(s.path))).toBe(true);
  });
});
