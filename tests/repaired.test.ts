import { beforeEach, describe, expect, it, vi } from "vitest";

// "/repaired ABC1234" from the Telegram group (23 Dec 2026), through the door the polling program uses.
type Row = Record<string, unknown>;
const h = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, broken: "", sheet: [] as string[][] }));
vi.mock("@/lib/docsbible/review-server", () => ({
  docsDb: () => ({
    from(table: string) {
      const tests: ((r: Row) => boolean)[] = [];
      let patch: Row | null = null, one = false;
      const run = () => {
        if (h.broken === table) return { data: null, error: { message: "down" } };
        const rows = (h.tables[table] ??= []).filter((r) => tests.every((t) => t(r)));
        if (patch) rows.forEach((r) => Object.assign(r, patch));
        return { data: one ? (rows[0] ?? null) : rows, error: null };
      };
      const q = {
        select: () => q, order: () => q, limit: () => q,
        eq: (k: string, v: unknown) => { tests.push((r) => r[k] === v); return q; },
        is: (k: string, v: unknown) => { tests.push((r) => (r[k] ?? null) === v); return q; },
        maybeSingle: () => { one = true; return q; },
        update: (p: Row) => { patch = p; return q; },
        insert: async (r: Row) => { (h.tables[table] ??= []).push(r); return { error: null }; },
        then: (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, no),
      };
      return q;
    },
  }),
}));
vi.mock("@/lib/pricelist/sheet", () => ({ priceListSheetOn: () => true, readPriceListValues: async () => h.sheet, writeRemarks: vi.fn() }));
import { POST } from "@/app/api/repairs/route";

const ask = async (plate: string, token = "secret") => {
  const r = await POST(new Request("http://x/api/repairs", { method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ action: "repaired", plate, by: "Jun" }) }));
  return { status: r.status, body: await r.json() };
};
const job = (id: string, plate_no: string, problem: string, status = "IN PROGRESS") => ({ id, plate_no, problem, status, approval: "approved", ym: "2026", vehicle: "GEELY EX5", can_display: null });

describe("/repaired", () => {
  beforeEach(() => {
    vi.stubEnv("REPAIRS", "on"); vi.stubEnv("REPAIRS_BOT_TOKEN", "secret");
    h.broken = "";
    h.sheet = [["DISPLAY"], ["1", "2020", "VIOS", "", "", "", "", "", "SHT 1111"]];
    h.tables = {
      docs_units: [{ id: "a", plate_no: "GNV8342", stock_state: "For repair" }, { id: "b", plate_no: "NAS3571", stock_state: "Onhand" }, { id: "c", plate_no: "GAD9520", stock_state: "For repair" }],
      car_repairs: [job("1", "GNV8342", "Bumper Repaint"), job("2", "GNV8342", "Aircon"), job("3", "GNV8342", "Old one", "DONE"), job("4", "NAS3571", "Flat tire", "DONE")],
    };
  });

  it("marks every open repair done, names them, and the car is Onhand again", async () => {
    const { body } = await ask("gnv 8342");
    expect(body).toMatchObject({ ok: true, result: "repaired", message: "✅ REPAIRED\nGNV8342 2026 GEELY EX5\n• Bumper Repaint\n• Aircon\nMarked done by Jun" });
    expect(h.tables.car_repairs.map((r) => r.status)).toEqual(["DONE", "DONE", "DONE", "DONE"]);
    expect(h.tables.docs_units[0].stock_state).toBe("Onhand");
    expect((await ask("GNV8342")).body.result).toBe("not_for_repair"); // the same command again
  });
  it("says when the car does not exist, is not for repair, or has no repair listed, and changes nothing", async () => {
    const before = structuredClone(h.tables);
    expect((await ask("ZZZ9999")).body).toMatchObject({ result: "not_found", message: "❌ ZZZ9999 does not exist. Check the plate number." });
    expect((await ask("NAS3571")).body).toMatchObject({ result: "not_for_repair", message: "ℹ️ NAS3571 is not for repair." });
    expect((await ask("SHT1111")).body.result).toBe("not_for_repair"); // only on PRICELIST
    expect((await ask("GAD9520")).body.result).toBe("not_listed");
    expect(h.tables).toEqual(before);
  });
  it("a record that cannot be read is an error, not a car that does not exist", async () => {
    for (const t of ["car_repairs", "docs_units"]) { h.broken = t; expect(await ask("ZZZ9999")).toMatchObject({ status: 422, body: { ok: false } }); }
  });
  it("refuses a wrong password and an empty plate", async () => {
    expect((await ask("GNV8342", "nope")).status).toBe(401);
    expect((await ask(" - ")).status).toBe(422);
    expect(h.tables.car_repairs[0].status).toBe("IN PROGRESS");
  });
});
