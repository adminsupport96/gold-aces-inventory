import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "./harness";

// "Tell the Sales Manager it's sold" (migration 20261217000200): who told and when, kept; a report can be taken back.
let db: Db, who: string;
beforeAll(async () => {
  db = await createDb();
  who = (await db.query<{ id: string }>("insert into auth.users (email) values ('ana@example.test') returning id")).rows[0].id;
}, 60_000);

describe("sold reports", () => {
  it("keeps the plate, the note, who told and when; a plate as the app writes it; a note of 300 characters at most", async () => {
    const r = (await db.query<{ id: string; reported_at: string }>("insert into public.sold_reports (plate, note, reported_by) values ('ABC1234', 'paid in full', $1) returning id, reported_at", [who])).rows[0];
    expect(r.reported_at).toBeTruthy();
    await expect(db.query("insert into public.sold_reports (plate, reported_by) values ('abc 1234', $1)", [who])).rejects.toThrow();
    await expect(db.query("insert into public.sold_reports (plate, note, reported_by) values ('ABC1235', $2, $1)", [who, "x".repeat(301)])).rejects.toThrow();
    await expect(db.query("insert into public.sold_reports (plate) values ('ABC1236')")).rejects.toThrow(); // who told is required
    await db.query("update public.sold_reports set withdrawn_at = now(), withdrawn_by = $1 where id = $2", [who, r.id]);
  });
  it("keeps one open report per car; a taken-back one does not count", async () => {
    await db.query("insert into public.sold_reports (plate, reported_by) values ('ONE0001', $1)", [who]);
    await expect(db.query("insert into public.sold_reports (plate, reported_by) values ('ONE0001', $1)", [who])).rejects.toThrow();
    await db.query("update public.sold_reports set withdrawn_at = now() where plate = 'ONE0001'");
    await db.query("insert into public.sold_reports (plate, reported_by) values ('ONE0001', $1)", [who]);
  });
  it("can be applied twice", async () => {
    await db.exec(readFileSync("supabase/migrations/20261217000200_sold_reports.sql", "utf8"));
  });
});
