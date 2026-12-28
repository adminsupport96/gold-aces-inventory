import { readFileSync } from "node:fs";
import { beforeAll, expect, it } from "vitest";
import { createDb, type Db } from "./harness";

// One run at a time across servers (migration 20261228000400): the masterfile's lock is taken with one conditional update.
let db: Db;
beforeAll(async () => { db = await createDb(); }, 60_000);
const take = async () => (await db.query("update public.app_locks set held_until = now() + interval '2 minutes' where name = 'bible_sheet' and held_until < now() returning name")).rows.length;

it("is taken by one, free again when let go or past its time, closed to the browser, and can be applied twice", async () => {
  expect(await take()).toBe(1); expect(await take()).toBe(0);
  await db.query("update public.app_locks set held_until = now() - interval '1 second' where name = 'bible_sheet'");
  expect(await take()).toBe(1);
  await db.exec(readFileSync("supabase/migrations/20261228000400_app_locks.sql", "utf8"));
  expect(await take()).toBe(0);
  for (const role of ["anon", "authenticated"]) { await db.exec(`set role ${role}`); await expect(db.query("select * from public.app_locks")).rejects.toThrow(/permission denied/); await db.exec("reset role"); }
});
