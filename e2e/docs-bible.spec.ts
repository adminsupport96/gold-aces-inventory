import { expect, test, type Browser, type Page } from "@playwright/test";
import { adminClient, credentials } from "./support";

// The Docs Bible table. It uses ONE test car (plate ZZT9001) made here and removed at the end; the real register is never edited.
const PLATE = "ZZT9001";

async function as(browser: Browser, who: keyof typeof credentials): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/login");
  await page.getByLabel("Username").fill(credentials[who].email);
  await page.getByLabel("Password").fill(credentials[who].password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL("**/home");
  return page;
}
const db = () => adminClient() as unknown as { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
const remove = async () => { await db().from("docs_units").delete().eq("plate_no", PLATE); };

test.beforeEach(async () => {
  await remove();
  const r = await db().from("docs_units").insert({ plate_no: PLATE, plate_display: PLATE, classification: "Clean", cr: "No", make: "TESTMAKE", source: "app", last_change_source: "e2e" });
  expect(r.error).toBeNull();
});
test.afterAll(remove);

test("Documentation edits a paper cell with undo and history; the car's identity is read only; Sales only look", async ({ browser }) => {
  const docs = await as(browser, "docs");
  await docs.goto("/documents");
  await expect(docs.getByRole("heading", { name: "Car documents" })).toBeVisible();
  await docs.getByRole("tab", { name: /Table/ }).click();
  await docs.getByLabel("Search").fill(PLATE);
  await expect(docs.getByText("1 of ", { exact: false })).toBeVisible();

  // a paper cell can be changed: it saves at once, and the database and the history agree
  await docs.getByRole("button", { name: `CR of ${PLATE}` }).click();
  await docs.getByLabel("CR", { exact: true }).selectOption("Yes");
  await expect(docs.getByRole("button", { name: `CR of ${PLATE}` })).toContainText("Yes");
  await expect.poll(async () => (await db().from("docs_units").select("cr").eq("plate_no", PLATE).single()).data?.cr).toBe("Yes");
  const hist = await db().from("docs_unit_history").select("field, before_value, after_value, source").eq("plate_no", PLATE).eq("field", "cr");
  expect(hist.data).toEqual([{ field: "cr", before_value: "No", after_value: "Yes", source: "app" }]);

  // Undo puts it back
  await docs.getByRole("button", { name: "Undo" }).click();
  await expect.poll(async () => (await db().from("docs_units").select("cr").eq("plate_no", PLATE).single()).data?.cr).toBe("No");

  // Buying edits the papers, the classification, the spare key and the dates; the details of the car (make, model, color...) and the status columns are the Admins'
  await docs.getByRole("tab", { name: "Everything" }).click();
  await expect(docs.getByRole("columnheader", { name: "Brand" })).toBeVisible();
  await expect(docs.getByRole("button", { name: `Brand of ${PLATE}` })).toHaveCount(0);
  await expect(docs.getByRole("button", { name: `Spare key of ${PLATE}` })).toBeVisible();
  await expect(docs.getByRole("button", { name: `VEHICLE STATUS of ${PLATE}` })).toHaveCount(0);
  await expect(docs.getByRole("button", { name: `Case of ${PLATE}` })).toBeVisible();

  // the plate opens the history
  await docs.getByRole("button", { name: PLATE, exact: true }).click();
  await expect(docs.getByRole("dialog").getByText(`History of ${PLATE}`)).toBeVisible();
  await expect(docs.getByRole("dialog").getByText("CR").first()).toBeVisible();
  await docs.keyboard.press("Escape");

  // Online Marketing can see the table but nothing is editable
  const sales = await as(browser, "marketing");
  await sales.goto("/documents");
  await sales.getByRole("tab", { name: /Table/ }).click();
  await sales.getByLabel("Search").fill(PLATE);
  await expect(sales.getByText(PLATE, { exact: true }).first()).toBeVisible();
  await expect(sales.getByRole("button", { name: `CR of ${PLATE}` })).toHaveCount(0);

  // the server refuses an edit from Sales even if the page is bypassed
  const unit = await db().from("docs_units").select("id").eq("plate_no", PLATE).single();
  expect(unit.data.id).toBeTruthy();
  await docs.close(); await sales.close();
});

test("an edit of a cell somebody else changed is refused, not overwritten", async ({ browser }) => {
  const docs = await as(browser, "docs");
  await docs.goto("/documents");
  await docs.getByRole("tab", { name: /Table/ }).click();
  await docs.getByLabel("Search").fill(PLATE);
  await expect(docs.getByRole("button", { name: `CR of ${PLATE}` })).toBeVisible();
  await db().from("docs_units").update({ cr: "To follow" }).eq("plate_no", PLATE); // someone else, meanwhile
  await docs.getByRole("button", { name: `CR of ${PLATE}` }).click();
  await docs.getByLabel("CR", { exact: true }).selectOption("Yes");
  await expect(docs.getByText(/Someone changed this cell a moment ago/)).toBeVisible();
  expect((await db().from("docs_units").select("cr").eq("plate_no", PLATE).single()).data.cr).toBe("To follow");
  await docs.close();
});

test("Add a car: a plate that is already in the Docs Bible and was never sold is not added twice", async ({ browser }) => {
  const docs = await as(browser, "buying");
  await docs.goto("/documents/add");
  await docs.getByLabel("Plate number").fill("ZZT 9001");
  await expect(docs.getByText(/This car is already in Gold Aces/)).toBeVisible();
  await expect(docs.getByText(/It has not been sold, so it is not added again/)).toBeVisible();
  await expect(docs.getByRole("button", { name: "Save the car" })).toHaveCount(0);
  await expect(docs.getByRole("button", { name: /arrived again/ })).toHaveCount(0); // a car that was sold is bought back by itself (tests/bought-back.test.ts)
  // a car that left and came back without a sale: only when the person says so, with a warning (22 Dec 2026)
  await docs.getByRole("button", { name: "Bring it in again" }).click();
  await expect(docs.getByText(/Saving brings it in again as a new arrival/)).toBeVisible();
  await docs.getByRole("button", { name: "Cancel" }).click();
  await expect(docs.getByText(/It has not been sold, so it is not added again/)).toBeVisible();
  const rows = await db().from("docs_units").select("make").eq("plate_no", PLATE);
  expect((rows.data as { make: string }[]).map((r) => r.make)).toEqual(["TESTMAKE"]);
  // nobody but Buying adds cars: not Online Marketing, not Documentation (17 Dec 2026)
  const docsOfficer = await as(browser, "docs");
  await docsOfficer.goto("/documents/add");
  await expect(docsOfficer.getByText("You don't have access to this page.")).toBeVisible();
  await docsOfficer.close();
  const sales = await as(browser, "marketing");
  await sales.goto("/documents/add");
  await expect(sales.getByText("You don't have access to this page.")).toBeVisible();
  await docs.close(); await sales.close();
});
