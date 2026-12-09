import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "./harness";

let db: Db;
beforeAll(async () => { db = await createDb(); }, 60_000);

describe("sale payments from the sheet (migration 79)", () => {
  it("a sale record can come from the sheet, and its payments go when it goes", async () => {
    await db.query("insert into public.car_sales (plate_no, buyer, source, source_key) values ('NKH7462', 'JUAN', 'sheet', 'sheet|T|NKH7462')");
    const { rows } = await db.query<{ id: string }>("select id from public.car_sales where plate_no = 'NKH7462'");
    await db.query("insert into public.car_sale_payments (sale_id, plate_no, stage, amount, source_tab, source_row) values ($1, 'NKH7462', 'reservation', 20000, 'T', 3)", [rows[0].id]);
    await expect(db.query("insert into public.car_sale_payments (sale_id, plate_no, stage, amount, source_tab, source_row) values ($1, 'NKH7462', 'reservation', 1, 'T', 3)", [rows[0].id])).rejects.toThrow();
    await expect(db.query("insert into public.car_sale_payments (sale_id, plate_no, stage, amount, source_tab, source_row) values ($1, 'NKH7462', 'bonus', 1, 'T', 4)", [rows[0].id])).rejects.toThrow();
    await db.query("delete from public.car_sales where id = $1", [rows[0].id]);
    expect((await db.query("select 1 from public.car_sale_payments")).rows.length).toBe(0);
  });
});

describe("sale records keep the passbook's columns (migration 94)", () => {
  it("a sale keeps what the passbook said, and a trade-in is a payment", async () => {
    await db.query("insert into public.car_sales (plate_no, buyer, source, source_key, passbook_balance, passbook_row, passbook_state) values ('NBS7981', 'DANIEL', 'sheet', 'sheet|O|NBS7981', 0, 'SALES MONITORING OCTOBER 2026 row 17', 'done')");
    const { rows } = await db.query<{ id: string }>("select id from public.car_sales where plate_no = 'NBS7981'");
    await db.query("insert into public.car_sale_payments (sale_id, plate_no, stage, amount, source_tab, source_row) values ($1, 'NBS7981', 'trade_in', 580000, 'O', 17)", [rows[0].id]);
  });
});

describe("the sheet copies are gone (migration 100)", () => {
  it("drops the copies of the sheets, their copy function and the sold-sheet requests, and keeps the date reader the OR expiry uses", async () => {
    for (const t of ["sheet_bank_lines", "sheet_sale_payments", "sheet_sync_tabs", "sheet_purchases", "sheet_holds", "sheet_sold_rows", "sheet_sale_entries", "sheet_copy_tabs", "sheet_inventory_rows", "sheet_sold_info_rows", "sheet_in_lieu", "sheet_sale_rows", "sold_sheet_requests", "sold_sheet_files", "unit_sheet_sync", "dashboard_snapshots"])
      expect((await db.query("select to_regclass($1) as t", [`public.${t}`])).rows[0]).toEqual({ t: null });
    expect((await db.query("select to_regprocedure('public.replace_sheet_rows(text, text, jsonb)') as f")).rows[0]).toEqual({ f: null });
    expect((await db.query<{ d: string }>("select public.parse_sheet_date('3/7/2027')::text as d")).rows[0].d).toBe("2027-03-07");
  });
});
