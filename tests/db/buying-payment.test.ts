import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { BUYING_PAYMENTS } from "../../src/lib/cars/buying-payment";
import { createDb } from "./harness";

it("the database takes every payment to the seller the app offers, and nothing else", async () => {
  const db = await createDb();
  await db.exec(readFileSync("supabase/migrations/20261222000400_buying_payment_initial.sql", "utf8")); // safe to run twice
  await db.query("insert into public.docs_units (plate_no, plate_display) values ('PAY0001', 'PAY0001')");
  const set = (v: string) => db.query("update public.docs_units set buying_payment = $1 where plate_no = 'PAY0001'", [v]);
  for (const [value] of BUYING_PAYMENTS) await set(value);
  await expect(set("half")).rejects.toThrow(/buying_payment/);
}, 60_000);
