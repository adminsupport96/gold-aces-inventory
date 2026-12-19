import { afterEach, expect, it, vi } from "vitest";
import { priceListTestMode } from "@/lib/pricelist/sheet";
import { mirrorFromSheet } from "@/lib/pricelist/mirror";
import { pricelistWaiting } from "@/lib/pricelist/handover";

afterEach(() => vi.unstubAllEnvs());

it("on a test sheet the app changes no car and sends no 9:00 list, without even reading (19 Dec 2026)", async () => {
  vi.stubEnv("PRICELIST_SHEET_ID", "test-copy"); vi.stubEnv("PRICELIST_TEST_MODE", "yes");
  expect(priceListTestMode()).toBe(true);
  await expect(mirrorFromSheet()).resolves.toEqual({ created: [], changed: [], removed: [], blocked: 0 });
  await expect(pricelistWaiting("2026-12-19")).resolves.toEqual({ sent: 0 });
  vi.stubEnv("PRICELIST_TEST_MODE", "");
  expect(priceListTestMode()).toBe(false);
});
