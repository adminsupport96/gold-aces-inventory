import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createDb } from "./harness";

describe("migration 98: one place per kind of history", () => {
  it("moves what only the old tables had, then drops them, and a price change is still recorded once", async () => {
    const db = await createDb({ upTo: "20261203000097_zzz" });
    await db.query("insert into public.docs_units (plate_no, plate_display, list_price) values ('AAA1111', 'AAA 1111', 500000)");
    await db.query("update public.docs_units set list_price = 480000 where plate_no = 'AAA1111'"); // in both tables already
    // a change only car_price_history has (made while the prices lived on car_stock)
    await db.query(`insert into public.car_price_history (unit_id, plate_no, field, old_value, new_value, changed_at)
      select id, plate_no, 'target_price', 450000, 440000, '2026-11-19 10:00+08' from public.docs_units where plate_no = 'AAA1111'`);
    await db.query(`insert into public.docs_handoff_events (plate_no, event, event_date, person, original_text, source)
      values ('AAA1111', 'submitted', '2026-09-28', 'JEP', 'SUBMITTED TO JEP 9/28', 'import'), ('AAA1111', 'received', '2026-11-07', 'JEP', 'app copy', 'app')`);

    await db.exec(readFileSync("supabase/migrations/20261204000098_one_history.sql", "utf8"));

    const prices = (await db.query<{ field: string; after_value: string }>("select field, after_value from public.docs_unit_history where plate_no = 'AAA1111' and field in ('list_price', 'target_price') order by field")).rows;
    expect(prices).toEqual([{ field: "list_price", after_value: "480000.00" }, { field: "target_price", after_value: "440000.00" }]);
    const moved = (await db.query<{ action: string; text: string }>("select action, after->>'text' as text from public.audit_logs where after->>'plate' = 'AAA1111'")).rows;
    expect(moved).toEqual([{ action: "docs.handoff_sheet", text: "SUBMITTED TO JEP 9/28" }]); // the app's own handoffs are already in audit_logs
    expect((await db.query("select 1 from information_schema.tables where table_name in ('car_price_history', 'docs_handoff_events')")).rows).toHaveLength(0);

    await db.query("update public.docs_units set list_price = 470000 where plate_no = 'AAA1111'"); // no trigger left writing to a dropped table
    expect((await db.query("select 1 from public.docs_unit_history where field = 'list_price'")).rows).toHaveLength(2);
  }, 90_000);
});
