import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "./harness";

// A car bought back (migration 101): its first time round is kept in car_earlier_arrivals, and its first sale points at it.
let db: Db;
beforeAll(async () => { db = await createDb(); }, 60_000);

describe("earlier arrivals", () => {
  it("keeps one per car record, and a sale can be set aside for it", async () => {
    const unit = (await db.query<{ id: string }>("insert into public.docs_units (plate_no, plate_display, stock_state) values ('RBY0001', 'RBY0001', 'Sold') returning id")).rows[0].id;
    const kept = (await db.query<{ id: string }>("insert into public.car_earlier_arrivals (plate_no, unit_id, buyer, files) values ('RBY0001', $1, 'JUAN', '[{\"filename\":\"cr.jpg\"}]') returning id", [unit])).rows[0].id;
    await expect(db.query("insert into public.car_earlier_arrivals (plate_no, unit_id) values ('RBY0001', $1)", [unit])).rejects.toThrow(); // one per car record
    await expect(db.query("insert into public.car_earlier_arrivals (plate_no) values ('rby 1')")).rejects.toThrow(); // a plate as the app writes it
    const sale = (await db.query<{ id: string }>("insert into public.car_sales (plate_no) values ('RBY0001') returning id")).rows[0].id;
    await db.query("update public.car_sales set earlier_arrival_id = $1 where id = $2", [kept, sale]);
    expect((await db.query<{ earlier_arrival_id: string }>("select earlier_arrival_id from public.car_sales where id = $1", [sale])).rows[0].earlier_arrival_id).toBe(kept);
  });
  it("can be applied twice", async () => {
    await db.exec(readFileSync("supabase/migrations/20261215000101_earlier_arrivals.sql", "utf8"));
  });
});
