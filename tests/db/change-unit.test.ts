import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "./harness";

// Cancel by the Sales team, and change unit by the managers (migration 20261223000100).
let db: Db, sales: string, manager: string, marketing: string, buying: string, n = 0;
const user = async (role: string) => {
  const id = (await db.query<{ id: string }>("insert into auth.users (email) values ($1) returning id", [`${role}@example.test`])).rows[0].id;
  await db.query("update public.profiles set role = $2 where id = $1", [id, role]);
  return id;
};
const unit = (plate: string) => ({ make_type: "2023 Toyota Vios", plate, color: "Silver" });
const payload = (plates: string[], paid: string | null, over: Record<string, unknown> = {}) => ({
  receipt_no: `C-${++n}`, receipt_date: "2026-12-23", kind: "earnest", buyer: { name: "Test Buyer", contact: "09171234567" }, units: plates.map(unit),
  price: "500000", sale_type: "cash", due: { mode: "text", text: "soon" }, payments: paid ? [{ method: "cash", amount: paid, attachments: [] }] : [], ...over,
});
const call = async (fn: "submit_receipt" | "change_unit", actor: string, p: object) => (await db.query<{ r: Record<string, unknown> }>(`select public.${fn}($1, $2::jsonb, false) as r`, [actor, JSON.stringify(p)])).rows[0].r;
const cancel = (actor: string, id: unknown, reason = "Rejected by the financing") => db.query<{ r: Record<string, unknown> }>("select public.cancel_deal($1, $2, $3, 0) as r", [actor, id, reason]).then((x) => x.rows[0].r);
const one = async (sql: string, p: unknown[] = []) => (await db.query<Record<string, unknown>>(sql, p)).rows[0];

beforeAll(async () => { db = await createDb(); [sales, manager, marketing, buying] = await Promise.all(["sales", "sales_manager", "marketing_manager", "buying"].map(user)); }, 60_000);

describe("cancel", () => {
  it("Sales can, Buying cannot; the car is free for a new deal, and its open sold report is closed", async () => {
    const d = await call("submit_receipt", sales, payload(["CAN0001"], "20000"));
    await db.query("insert into public.sold_reports (plate, reported_by, released_at) values ('CAN0001', $1, now())", [sales]);
    await expect(cancel(buying, d.deal_id)).rejects.toThrow("not_allowed");
    expect(await cancel(sales, d.deal_id)).toMatchObject({ plates: ["CAN0001"], docs_given: ["CAN0001"] });
    expect(await one("select count(*)::int as n from public.sold_reports where plate = 'CAN0001' and withdrawn_at is null")).toEqual({ n: 0 });
    await call("submit_receipt", sales, payload(["CAN0001"], "10000")); // sold again
  });
});

describe("change unit", () => {
  it("makes a new deal and AR with what was paid carried over; the old AR stays as it was, its car is free", async () => {
    const old = await call("submit_receipt", sales, payload(["OLD0001"], "20000"));
    const before = await one("select receipt_no, amount, balance_after, snapshot from public.receipts where id = $1", [old.receipt_id]);
    const r = await call("change_unit", manager, payload(["NEW0001"], "5000", { changes_deal: old.deal_id, price: "600000", earlier: "999999" })); // the screen's own figure is ignored
    expect(r).toMatchObject({ freed: ["OLD0001"], docs_given: [] });
    expect(Number(r.balance_after)).toBe(575000);
    expect(await one("select status, cancel_reason from public.deals where id = $1", [old.deal_id])).toEqual({ status: "cancelled", cancel_reason: "Change unit to 2023 Toyota Vios (NEW0001)" });
    expect(await one("select receipt_no, amount, balance_after, snapshot from public.receipts where id = $1", [old.receipt_id])).toEqual(before);
    const d = await one("select changed_from, created_by, opening_paid from public.deals where id = $1", [r.deal_id]);
    expect([d.changed_from, d.created_by, Number(d.opening_paid)]).toEqual([old.deal_id, sales, 20000]);
    await call("submit_receipt", sales, payload(["OLD0001"], "10000")); // the first car sells to someone else
  });
  it("needs no payment that day; a normal AR still does", async () => {
    const old = await call("submit_receipt", sales, payload(["OLD0002"], "20000"));
    expect(Number((await call("change_unit", marketing, payload(["NEW0002"], null, { changes_deal: old.deal_id }))).balance_after)).toBe(480000);
    await expect(call("submit_receipt", sales, payload(["NEW0003"], null))).rejects.toThrow("payment_required");
  });
  it("can change again, and back to the first car", async () => {
    const a = await call("submit_receipt", sales, payload(["OLD0004"], "20000"));
    const b = await call("change_unit", manager, payload(["NEW0004"], null, { changes_deal: a.deal_id }));
    const c = await call("change_unit", manager, payload(["OLD0004"], "1000", { changes_deal: b.deal_id }));
    expect(Number(c.balance_after)).toBe(479000);
  });
  it("of two cars, frees only the one that was changed", async () => {
    const old = await call("submit_receipt", sales, payload(["TWO0001", "TWO0002"], "20000"));
    expect(await call("change_unit", manager, payload(["TWO0001", "TWO0003"], null, { changes_deal: old.deal_id }))).toMatchObject({ freed: ["TWO0002"] });
  });
  it("refuses, and changes nothing: a salesperson, the same car, a car in another deal, a released loan, a car cheaper than what was paid", async () => {
    const old = await call("submit_receipt", sales, payload(["OLD0005"], "20000")), at = { changes_deal: old.deal_id };
    await call("submit_receipt", sales, payload(["TAK0001"], "20000"));
    await expect(call("change_unit", sales, payload(["NEW0005"], null, at))).rejects.toThrow("not_allowed");
    await expect(call("change_unit", manager, payload(["OLD 0005"], null, at))).rejects.toThrow("same_unit");
    await expect(call("change_unit", manager, payload(["TAK0001"], null, at))).rejects.toThrow("plate_in_use");
    await expect(call("change_unit", manager, payload(["NEW0005"], null, { ...at, price: "10000" }))).rejects.toThrow("overpayment");
    await db.query("update public.deals set loan_status = 'released' where id = $1", [old.deal_id]);
    await expect(call("change_unit", manager, payload(["NEW0005"], null, at))).rejects.toThrow("loan_already_released");
    expect(await one("select d.status, u.active from public.deals d join public.deal_units u on u.deal_id = d.id where d.id = $1", [old.deal_id])).toEqual({ status: "open", active: true });
  });
  it("can be applied twice", async () => { await db.exec(readFileSync("supabase/migrations/20261223000100_change_unit.sql", "utf8")); });
});
