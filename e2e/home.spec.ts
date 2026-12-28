import { expect, test, type Page } from "@playwright/test";
import { credentials } from "./support";

// Home is on for Sales and the Sales Manager only, who land on it (29 Dec 2026). Everyone else lands on Car Inventory; the Dashboard is off (src/lib/features.ts).

async function login(page: Page, who: keyof typeof credentials) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(credentials[who].email);
  await page.getByLabel("Password").fill(credentials[who].password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL(who === "sales" ? "**/home" : "**/cars");
}

test("the app, and old Home and Dashboard bookmarks, open the person's first page; the Dashboard is in no menu", async ({ browser }) => {
  for (const who of ["admin", "sales"] as const) {
    const page = await (await browser.newContext()).newPage();
    await login(page, who);
    for (const old of ["/", "/home", "/dashboard", "/dashboard/buy"]) { await page.goto(old); await page.waitForURL(who === "sales" ? "**/home" : "**/cars"); }
    await expect(page.getByRole("heading", { name: who === "sales" ? /^Hi, / : "Car Inventory" })).toBeVisible();
    for (const name of who === "sales" ? ["Dashboard"] : ["Home", "Dashboard"]) await expect(page.getByRole("link", { name, exact: true })).toHaveCount(0);
    await page.close();
  }
});
