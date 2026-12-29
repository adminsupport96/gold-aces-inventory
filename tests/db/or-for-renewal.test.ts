import { beforeAll, expect, it } from "vitest";
import { createDb, type Db } from "./harness";

let db: Db;
beforeAll(async () => { db = await createDb(); }, 60_000);
it("the OR can say FOR RENEWAL, no other paper can, and no other word is taken", async () => {
  const add = (plate: string, col: string, v: string) => db.query(`insert into public.docs_units (plate_no, plate_display, ${col}) values ('${plate}', '${plate}', '${v}')`);
  await add("REN0001", "or_receipt", "FOR RENEWAL");
  await expect(add("REN0002", "cr", "FOR RENEWAL")).rejects.toThrow(); await expect(add("REN0003", "or_receipt", "MAYBE")).rejects.toThrow();
});
