import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "./harness";

// Cancel by the Sales team, and change unit by the managers (migrations 20261223000100 and 20261223000200: both leave the receipts VOID).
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
    await db.query("insert into public.unit_folders (plate_no, plate_display, match_status, deal_id) values ('CAN0001', 'CAN0001', 'none', $1)", [d.deal_id]);
    await db.query("insert into public.folder_files (plate_no, drive_file_id, filename, stage, doc_types) values ('CAN0001', 'id-1', 'id.jpg', 'out', '{buyer_id}'), ('CAN0001', 'cr-1', 'cr.jpg', 'in', '{certificate_of_registration}')");
    await db.query("insert into public.unit_stage_approvals (plate_no, stage) values ('CAN0001', 'out')");
    await expect(cancel(buying, d.deal_id)).rejects.toThrow("not_allowed");
    expect(await cancel(sales, d.deal_id)).toMatchObject({ plates: ["CAN0001"], docs_given: ["CAN0001"] });
    expect(await one("select count(*)::int as n from public.sold_reports where plate = 'CAN0001' and withdrawn_at is null")).toEqual({ n: 0 });
    expect(await one("select status, void_reason from public.receipts where id = $1", [d.receipt_id])).toEqual({ status: "void", void_reason: "Rejected by the financing" });
    expect(await one("select event, target from public.sync_jobs where receipt_id = $1 and event = 'cancel' and target = 'inventory'", [d.receipt_id])).toBeTruthy(); // clears PRICELIST
    expect(await one("select deal_id from public.unit_folders where plate_no = 'CAN0001'")).toEqual({ deal_id: null });
    // the old buyer's ID leaves the OUT documents and stays with the void receipt; the car's own papers do not move
    expect((await db.query("select drive_file_id, stage, archive_tag, receipt_id from public.folder_files where plate_no = 'CAN0001' order by drive_file_id")).rows).toEqual([
      { drive_file_id: "cr-1", stage: "in", archive_tag: null, receipt_id: null }, { drive_file_id: "id-1", stage: "in", archive_tag: "Cancelled sale", receipt_id: d.receipt_id }]);
    expect(await one("select count(*)::int as n from public.unit_stage_approvals where plate_no = 'CAN0001'")).toEqual({ n: 0 });
    await call("submit_receipt", sales, payload(["CAN0001"], "10000")); // sold again
  });
});

describe("change unit", () => {
  it("makes a new deal and AR with the same payments; the old AR is void with its signed copy kept out of the OUT papers, its car is free", async () => {
    const old = await call("submit_receipt", sales, payload(["OLD0001"], "20000", { earlier: "1000" }));
    await db.query("insert into public.unit_folders (plate_no, plate_display, match_status) values ('OLD0001', 'OLD0001', 'none') on conflict do nothing");
    await db.query("insert into public.folder_files (plate_no, drive_file_id, filename, stage, doc_types, receipt_id) values ('OLD0001', 'signed-1', 'ar.jpg', 'out', '{acknowledgement_receipt}', $1)", [old.receipt_id]);
    const r = await call("change_unit", manager, payload(["NEW0001"], "25000", { changes_deal: old.deal_id, price: "600000", earlier: "999999" })); // the screen's own earlier payments are ignored
    expect(r).toMatchObject({ freed: ["OLD0001"], docs_given: [] });
    expect(Number(r.balance_after)).toBe(574000); // 20,000 again and 5,000 more that day, with the 1,000 from before the first AR
    expect(await one("select status, cancel_reason from public.deals where id = $1", [old.deal_id])).toEqual({ status: "cancelled", cancel_reason: "Change unit to 2023 Toyota Vios (NEW0001)" });
    expect(await one("select status, void_reason from public.receipts where id = $1", [old.receipt_id])).toEqual({ status: "void", void_reason: "Change unit to 2023 Toyota Vios (NEW0001)" });
    expect(await one("select archive, archive_tag from public.folder_files where drive_file_id = 'signed-1'")).toEqual({ archive: "payment", archive_tag: "Signed receipt" });
    expect(await one("select count(*)::int as n from public.sync_jobs where receipt_id = $1 and event = 'cancel' and target = 'inventory'", [old.receipt_id])).toEqual({ n: 1 });
    const d = await one("select changed_from, created_by, opening_paid from public.deals where id = $1", [r.deal_id]);
    expect([d.changed_from, d.created_by, Number(d.opening_paid)]).toEqual([old.deal_id, sales, 1000]);
    await call("submit_receipt", sales, payload(["OLD0001"], "10000")); // the first car sells to someone else
  });
  it("needs what was already paid on the new AR; a normal AR still needs a payment", async () => {
    const old = await call("submit_receipt", sales, payload(["OLD0002"], "20000"));
    await expect(call("change_unit", marketing, payload(["NEW0002"], "19999", { changes_deal: old.deal_id }))).rejects.toThrow("carried_less");
    expect(Number((await call("change_unit", marketing, payload(["NEW0002"], "20000", { changes_deal: old.deal_id }))).balance_after)).toBe(480000);
    await expect(call("submit_receipt", sales, payload(["NEW0003"], null))).rejects.toThrow("payment_required");
  });
  it("can change again, and back to the first car", async () => {
    const a = await call("submit_receipt", sales, payload(["OLD0004"], "20000"));
    const b = await call("change_unit", manager, payload(["NEW0004"], "20000", { changes_deal: a.deal_id }));
    const c = await call("change_unit", manager, payload(["OLD0004"], "21000", { changes_deal: b.deal_id }));
    expect(Number(c.balance_after)).toBe(479000);
  });
  it("of two cars, frees only the one that was changed", async () => {
    const old = await call("submit_receipt", sales, payload(["TWO0001", "TWO0002"], "20000"));
    expect(await call("change_unit", manager, payload(["TWO0001", "TWO0003"], "20000", { changes_deal: old.deal_id }))).toMatchObject({ freed: ["TWO0002"] });
  });
  it("refuses, and changes nothing: a salesperson, the same car, a car in another deal, a released loan, a car cheaper than what was paid", async () => {
    const old = await call("submit_receipt", sales, payload(["OLD0005"], "20000")), at = { changes_deal: old.deal_id };
    await call("submit_receipt", sales, payload(["TAK0001"], "20000"));
    await expect(call("change_unit", sales, payload(["NEW0005"], "20000", at))).rejects.toThrow("not_allowed");
    await expect(call("change_unit", manager, payload(["OLD 0005"], "20000", at))).rejects.toThrow("same_unit");
    await expect(call("change_unit", manager, payload(["TAK0001"], "20000", at))).rejects.toThrow("plate_in_use");
    await expect(call("change_unit", manager, payload(["NEW0005"], "20000", { ...at, price: "10000" }))).rejects.toThrow("overpayment");
    await db.query("update public.deals set loan_status = 'released' where id = $1", [old.deal_id]);
    await expect(call("change_unit", manager, payload(["NEW0005"], "20000", at))).rejects.toThrow("loan_already_released");
    expect(await one("select d.status, u.active from public.deals d join public.deal_units u on u.deal_id = d.id where d.id = $1", [old.deal_id])).toEqual({ status: "open", active: true });
  });
  it("can be applied twice", async () => { await db.exec(readFileSync("supabase/migrations/20261223000200_receipt_void_and_proofs.sql", "utf8")); });
});
