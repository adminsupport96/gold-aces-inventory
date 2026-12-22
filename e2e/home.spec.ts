import { expect, test, type Page } from "@playwright/test";
import { credentials } from "./support";

// Everyone lands on Car Inventory: Home and the Dashboard are switched off (22 Dec 2026, src/lib/features.ts).

async function login(page: Page, who: keyof typeof credentials) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(credentials[who].email);
  await page.getByLabel("Password").fill(credentials[who].password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL("**/cars");
}

test("the app, and old Home and Dashboard bookmarks, open Car Inventory; neither is in the menu", async ({ browser }) => {
  for (const who of ["admin", "sales"] as const) {
    const page = await (await browser.newContext()).newPage();
    await login(page, who);
    for (const old of ["/", "/home", "/dashboard", "/dashboard/buy"]) { await page.goto(old); await page.waitForURL("**/cars"); }
    await expect(page.getByRole("heading", { name: "Car Inventory" })).toBeVisible();
    for (const name of ["Home", "Dashboard"]) await expect(page.getByRole("link", { name, exact: true })).toHaveCount(0);
    await page.close();
  }
});
