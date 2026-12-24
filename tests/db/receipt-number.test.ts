import { beforeAll, expect, it } from "vitest";
import { nextReceiptNo, saveNumbered } from "@/lib/deal/receipt-no";
import { createDb, type Db } from "./harness";

// People who save a receipt at the same moment, on the project's real migrations: each gets a number of their own, and a refused try leaves nothing.
let db: Db;
let sales: string;
beforeAll(async () => {
  db = await createDb();
  sales = (await db.query<{ id: string }>("insert into auth.users (email) values ('sales@example.test') returning id")).rows[0].id;
  await db.query("update public.profiles set role = 'sales' where id = $1", [sales]);
}, 60_000);

const next = async () => nextReceiptNo((await db.query<{ receipt_no: string }>("select receipt_no from public.receipts")).rows.map((r) => r.receipt_no), 1000);
const save = (plate: string) => async (receipt_no: string) => {
  const payload = {
    receipt_no, receipt_date: "2026-12-24", kind: "partial", buyer: { name: `Buyer ${plate}` }, units: [{ make_type: "2023 Toyota Vios", plate }],
    price: "500000", sale_type: "cash", due: { mode: "text", text: "soon" }, payments: [{ method: "cash", amount: "100000" }],
  };
  return db.query("select public.submit_receipt($1, $2::jsonb, false)", [sales, JSON.stringify(payload)]).then(() => ({ error: null }), (e: Error) => ({ error: { message: e.message } }));
};
const count = async (table: string) => Number((await db.query<{ n: string }>(`select count(*) as n from public.${table}`)).rows[0].n);

it("two salespeople who see the same number and save together get 1000 and 1001", async () => {
  const seen = await Promise.all([next(), next()]);
  expect(seen).toEqual(["1000", "1000"]);
  const done = await Promise.all(["ZZT 1001", "ZZT 1002"].map((plate, i) => saveNumbered(seen[i], next, save(plate))));
  expect(done.map((d) => d.error)).toEqual([null, null]);
  const rows = (await db.query<{ receipt_no: string }>("select receipt_no from public.receipts order by receipt_no")).rows;
  expect(rows.map((r) => r.receipt_no)).toEqual(["1000", "1001"]);
  expect(await count("deals")).toBe(2); // the refused try left no deal behind
});

it("the same car sold twice at once is still refused, not tried again", async () => {
  const seen = await next();
  const done = await Promise.all([1, 2].map(() => saveNumbered(seen, next, save("ZZT 1003"))));
  expect(done.filter((d) => !d.error)).toHaveLength(1);
  expect(done.find((d) => d.error)?.error?.message).toContain("plate_in_use");
  expect(await count("deals")).toBe(3);
});
