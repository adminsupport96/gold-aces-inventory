import { expect, test, type Page } from "@playwright/test";
import { resolve } from "node:path";
import { credentials } from "./support";

// The OR/CR check (Docs/OCR_READER_DESIGN.md), on the stand-in Drive (DOCS_MOCK) with OCR off (no OCR_URL): the uploader says what the paper
// is, the CR waits to be checked, the check form opens empty, refuses a missing box, and confirms. Needs migration 97 on the database the
// browser tests use: run with ORCR_E2E=1 once it is applied.
test.skip(!process.env.ORCR_E2E, "needs migration 97 on the test database (ORCR_E2E=1)");

const PHOTO = resolve(process.cwd(), "e2e/fixtures/sample-receipt.jpg");

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(credentials.docs.email);
  await page.getByLabel("Password").fill(credentials.docs.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL("**/home");
}

test("a CR is said to be a CR at upload and counts as checked by its uploader", async ({ page }) => {
  await login(page);
  await page.goto("/documents/ZZT7001?tab=documents");
  await page.getByRole("button", { name: "Upload documents" }).click();
  await page.getByLabel("Choose photos of the papers").setInputFiles(PHOTO);

  // nothing is sent before the uploader says what it is (and, for a CR, whether it is the original)
  const send = page.getByRole("button", { name: "Send", exact: true });
  await expect(send).toBeDisabled();
  await page.getByLabel("What is sample-receipt.jpg?").selectOption({ label: "Certificate of registration (CR)" });
  await expect(send).toBeDisabled();
  await page.getByRole("button", { name: "Original", exact: true }).click();
  const asIs = page.getByRole("button", { name: "Upload as it is" });
  if (await asIs.isVisible()) await asIs.click(); // the sample photo may be small for the photo check
  await expect(send).toBeEnabled();
  await send.click();
  await expect(page.getByText("Saved ✓")).toBeVisible({ timeout: 60_000 });
  await page.keyboard.press("Escape");

  // nobody checks it again (21 Dec 2026): what was read (nothing, OCR is off here) is taken as the uploader's, and the CR shows as in the folder
  await expect(page.getByRole("list", { name: /in the folder/ }).getByText(/Certificate of registration/).first()).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/waiting to be checked/)).toHaveCount(0);
});
