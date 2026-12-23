import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { createDb } from "./harness";

it("a report waiting for approval starts, its car is For repair unless it can be displayed, and running it twice changes nothing", async () => {
  const db = await createDb();
  await db.exec(`
    insert into public.docs_units (plate_no, plate_display, source, stock_state) values ('AAA1111', 'AAA1111', 'app', 'Onhand'), ('BBB2222', 'BBB2222', 'app', 'Onhand'), ('CCC3333', 'CCC3333', 'app', 'Reserved');
    insert into public.car_repairs (plate_no, problem, status, approval, can_display) values
      ('AAA1111', 'Repaint', 'PENDING APPROVAL', 'pending', null), ('BBB2222', 'Tint', 'PENDING APPROVAL', 'pending', true), ('CCC3333', 'Aircon', 'PENDING APPROVAL', 'pending', false), ('AAA1111', 'Old', 'REJECTED', 'rejected', null);
    insert into public.repair_people (tg_id, name, role) values (1, 'Ana', 'approver');`);
  const sql = readFileSync("supabase/migrations/20261223000300_repairs_start_at_once.sql", "utf8");
  await db.exec(sql); await db.exec(sql);
  expect((await db.query("select problem, status, approval from public.car_repairs order by problem")).rows).toEqual([
    { problem: "Aircon", status: "IN PROGRESS", approval: "approved" }, { problem: "Old", status: "REJECTED", approval: "rejected" }, { problem: "Repaint", status: "IN PROGRESS", approval: "approved" }, { problem: "Tint", status: "IN PROGRESS", approval: "approved" }]);
  expect((await db.query("select plate_no, stock_state from public.docs_units order by plate_no")).rows).toEqual([{ plate_no: "AAA1111", stock_state: "For repair" }, { plate_no: "BBB2222", stock_state: "Onhand" }, { plate_no: "CCC3333", stock_state: "Reserved" }]);
  expect((await db.query("select count(*)::int as n from public.repair_events")).rows).toEqual([{ n: 3 }]);
  expect((await db.query("select role from public.repair_people")).rows).toEqual([{ role: "repairman" }]);
}, 60_000);
